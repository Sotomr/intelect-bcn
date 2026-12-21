"""Declarative organizer sources read from data/sources.json.

Adding a website no longer needs a hand-written parser: each registry row names
one generic adapter plus the exact listing URL and the event-link policy.

Adapters
  tribe_api      WordPress "The Events Calendar" REST API (/wp-json/tribe/events/v1/events)
  ics            Public iCalendar subscription
  jsonld         Listing page carrying schema.org Event JSON-LD
  jsonld_detail  Listing page linking to detail pages, each carrying schema.org Event JSON-LD
  json_api       Plain JSON API (open data portals, site APIs) with a field mapping

All network access goes through ``independent_radar.read`` so the public feed's
robots check, endpoint allowlist, retry policy and size bounds apply unchanged.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
import json
import re
from urllib.parse import urlencode, urljoin, urlsplit, urlunsplit

from bs4 import BeautifulSoup

try:
    from . import independent_radar as radar
    from .source_registry import load_registry, policy_rows, detail_fetch_rows  # noqa: F401
except ImportError:
    import independent_radar as radar
    from source_registry import load_registry, policy_rows, detail_fetch_rows  # noqa: F401


BARCELONA = re.compile(r"barcelona|\bbcn\b|\b080[0-4]\d\b", re.I)
MAX_DETAILS = 40


# ── helpers ─────────────────────────────────────────────────────────────────


def _keep(row, title, place="", category=""):
    folded = radar.fold(title)
    if row.get("filter") and not re.search(row["filter"], radar.fold(f"{title} {category}")):
        return False
    if row.get("exclude") and re.search(row["exclude"], folded):
        return False
    if row.get("barcelona_only") and not BARCELONA.search(radar.fold(place)):
        return False
    return True


def _with_query(url, params):
    if not params:
        return url
    return url + ("&" if "?" in url else "?") + urlencode(params)


def _plain(html):
    return radar.txt(BeautifulSoup(radar.clean(html), "html.parser"))


def _event_url(row, value, base):
    """Absolute https URL on the source's event host matching its path policy, else ''."""
    try:
        u = urlsplit(urljoin(base, value or ""))
    except ValueError:
        return ""
    if u.scheme != "https" or u.hostname != row["event_host"] or u.username or u.password or u.port:
        return ""
    if not re.fullmatch(row["event_path"], u.path or "/"):
        return ""
    return urlunsplit(("https", u.hostname, u.path or "/", "", ""))


def _url_template(row, item):
    template = row.get("url_template")
    if not template:
        return ""
    try:
        return template.format(**{k: v for k, v in item.items() if isinstance(v, (str, int))})
    except (KeyError, IndexError, ValueError):
        return ""


# ── adapters ────────────────────────────────────────────────────────────────


def tribe_api(row, start, end):
    """Paginated Events Calendar REST API."""
    records, page, url = [], 1, row["url"]
    while page <= 6:
        payload = radar.read(_with_query(url, {
            "start_date": start.isoformat(), "end_date": end.isoformat(),
            "per_page": 50, "page": page}), json_data=True)
        events = payload.get("events") if isinstance(payload, dict) else None
        if not isinstance(events, list):
            raise ValueError("missing public events list")
        for item in events:
            title = _plain(item.get("title"))
            d, t = radar.iso_local(radar.clean(item.get("start_date")).replace(" ", "T"))
            ed, et = radar.iso_local(radar.clean(item.get("end_date")).replace(" ", "T"))
            if not d or not start <= d <= end or item.get("status", "publish") != "publish":
                continue
            venue = item.get("venue") if isinstance(item.get("venue"), dict) else {}
            place = " ".join(radar.clean(venue.get(k)) for k in ("venue", "address", "city", "zip"))
            cats = " ".join(radar.clean(c.get("name")) for c in item.get("categories") or [] if isinstance(c, dict))
            if not _keep(row, title, place, cats):
                continue
            link = _event_url(row, item.get("url"), url)
            e = radar.make(row["organizer"], title, link, d,
                           time="" if item.get("all_day") else t,
                           end_time=et if ed == d and not item.get("all_day") else "",
                           venue=_plain(venue.get("venue")), address=_plain(venue.get("address")),
                           price=radar.clean(item.get("cost")),
                           registration=radar.clean(item.get("website")),
                           evidence="official public Events Calendar API")
            if e:
                records.append(e)
        if page >= int(payload.get("total_pages") or 1):
            break
        page += 1
    return records


def _ics_text(value):
    values = value if isinstance(value, list) else [value] if value is not None else []
    out = []
    for v in values:
        cats = getattr(v, "cats", None)
        out.extend(str(c) for c in cats) if cats is not None else out.append(str(v))
    return radar.clean(" ".join(out))


def ics(row, start, end):
    from icalendar import Calendar

    cal = Calendar.from_ical(radar.read(row["url"], calendar_data=True))
    records, invalid = [], 0
    for comp in cal.walk("VEVENT"):
        if radar.clean(comp.get("STATUS")).upper() == "CANCELLED":
            continue
        begins = getattr(comp.get("DTSTART"), "dt", None)
        if not isinstance(begins, datetime):
            continue  # all-day entries carry no start time
        if begins.tzinfo is None:
            begins = begins.replace(tzinfo=radar.MADRID)
        begins = begins.astimezone(radar.MADRID)
        if begins.strftime("%H:%M") == "00:00":
            continue  # midnight is a placeholder, not a real start time
        if not start <= begins.date() <= end:
            continue
        title = radar.clean(comp.get("SUMMARY"))
        place = radar.clean(comp.get("LOCATION"))
        if not title or not _keep(row, title, place, _ics_text(comp.get("CATEGORIES"))):
            continue
        link = _event_url(row, str(comp.get("URL") or ""), row["url"])
        if not link:
            # Many calendars put the event page only in the description.
            found = re.search(r"https://[^\s<>\"']+", str(comp.get("DESCRIPTION") or ""))
            link = _event_url(row, found.group(0), row["url"]) if found else ""
        # Calendars with no per-event page point to the organizer's agenda page.
        link = link or _event_url(row, row.get("fallback_url", ""), row["url"])
        if not link:
            invalid += 1
            continue
        finish = getattr(comp.get("DTEND"), "dt", None)
        if isinstance(finish, datetime):
            finish = (finish if finish.tzinfo else finish.replace(tzinfo=radar.MADRID)).astimezone(radar.MADRID)
        else:
            finish = None
        e = radar.make(row["organizer"], title, link, begins.date(), time=begins.strftime("%H:%M"),
                       end_time=finish.strftime("%H:%M") if finish and finish.date() == begins.date() and finish > begins else "",
                       venue=place.split(",")[0][:160], address=place[:200],
                       evidence="organizer iCalendar subscription")
        if e:
            records.append(e)
    return records, ("partial" if invalid and not records else "ok"), f"{invalid} entries without allowed link"


_OFFSET = re.compile(r'("(?:startDate|endDate|doorTime)"\s*:\s*"[^"]*?)(?:Z|[+-]\d\d:?\d\d)"')


def _ld(row, doc, base, start, end, fallback_url=""):
    if row.get("wall_clock"):
        # Some sites stamp local wall-clock times with a wrong UTC offset; read them as local.
        for script in doc.select("script[type='application/ld+json']"):
            if script.string:
                script.string = _OFFSET.sub(r'\1"', script.string)
    out = []
    for e in radar.ld_events(doc, base, row["organizer"]):
        day = date.fromisoformat(e.date)
        if not start <= day <= end or not _keep(row, e.title, f"{e.venue} {e.address}"):
            continue
        link = _event_url(row, e.url, base) or (fallback_url and _event_url(row, fallback_url, base))
        if not link:
            continue
        reg = e.registration if urlsplit(e.registration or "").hostname == row["event_host"] else ""
        out.append(radar.Event(**{**e.__dict__, "url": link, "registration": reg}))
    return out


def jsonld(row, start, end):
    return _ld(row, radar.read(row["url"]), row["url"], start, end)


def jsonld_detail(row, start, end):
    listing = radar.read(row["url"])
    pattern = re.compile(row.get("detail_link_regex") or "")
    links = []
    for a in listing.select("a[href]"):
        href = _event_url(row, a.get("href"), row["url"])
        if href and pattern.search(href) and href not in links:
            links.append(href)
    links = links[: int(row.get("max_details") or MAX_DETAILS)]
    if not links:
        raise ValueError("no detail links found on listing")
    records, failed = [], 0
    for link in links:
        try:
            records.extend(_ld(row, radar.read(link), link, start, end, fallback_url=link))
        except (OSError, ValueError, UnicodeError):
            failed += 1
    if failed == len(links):
        raise ValueError(f"all {failed} detail pages failed")
    return records, ("partial" if failed else "ok"), f"{failed}/{len(links)} detail pages failed"


def _dig(item, path):
    if not path:
        return None
    for key in path.split("."):
        if not key:
            continue
        item = item.get(key) if isinstance(item, dict) else None
    return item


def json_api(row, start, end):
    """Generic JSON list. ``fields`` maps title/start/end/url/venue/place to dotted keys."""
    params = {k: v.format(start=start.isoformat(), end=end.isoformat(),
                          end_next=(end + timedelta(days=1)).isoformat())
              for k, v in (row.get("params") or {}).items()}
    payload = radar.read(_with_query(row["url"], params), json_data=True)
    items = _dig(payload, row.get("items", "")) if row.get("items") else payload
    if not isinstance(items, list):
        raise ValueError("JSON API did not return a list")
    f = row.get("fields") or {}
    records, seen = [], set()
    for item in items:
        if not isinstance(item, dict):
            continue
        title = _plain(_dig(item, f.get("title", "title")))
        d, t = radar.iso_local(radar.clean(_dig(item, f.get("start", "start"))).replace(" ", "T"))
        ed, et = radar.iso_local(radar.clean(_dig(item, f.get("end", "end"))).replace(" ", "T"))
        if f.get("time") and (not t or t == "00:00"):
            # Date-only fields come back as midnight; the hour lives in a text field.
            # Free text such as "18.30 h", "A les 19 h" or "De 18.30 h a 20 h".
            hh = radar.labelled_hours(radar.clean(_dig(item, f["time"])))
            t = hh[0] if hh else ""
            et, ed = (hh[1], d) if len(hh) > 1 and hh[1] > t else (et, ed)
        if not d or not title or not t or not start <= d <= end:
            continue
        place = " ".join(radar.clean(_dig(item, f[k])) for k in ("venue", "place") if f.get(k))
        if not _keep(row, title, place, radar.clean(_dig(item, f.get("category", "")))):
            continue
        key = (radar.clean(_dig(item, f.get("id", ""))) or title, d, t)
        if key in seen:
            continue  # open data repeats an activity once per venue/day row
        seen.add(key)
        link = _event_url(row, _dig(item, f.get("url", "url")) or _url_template(row, item), row["url"])
        e = radar.make(row["organizer"], title, link, d, time=t, end_time=et if ed == d and et > t else "",
                       venue=radar.clean(_dig(item, f.get("venue", "")))[:160],
                       evidence="organizer structured JSON API")
        if e:
            records.append(e)
    return records


RUNNERS = {"tribe_api": tribe_api, "ics": ics, "jsonld": jsonld,
           "jsonld_detail": jsonld_detail, "json_api": json_api}
try:
    from .cinema_sources import RUNNERS as _CINEMA
except ImportError:
    from cinema_sources import RUNNERS as _CINEMA
RUNNERS.update(_CINEMA)


def run(row, start, end):
    return RUNNERS[row["adapter"]](row, start, end)
