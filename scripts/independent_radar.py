"""Public organizer radar. No Telegram, no credentials, no publishing.

Run python scripts/independent_radar.py --output /tmp/intelect-radar.json
No result from a source is distinct from a network or parsing failure.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta, timezone
from functools import partial
import json
from pathlib import Path
import re
from time import sleep
import unicodedata
from urllib.parse import urlencode, urljoin, urlsplit, urlunsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup


MADRID = ZoneInfo("Europe/Madrid")
MAX_BYTES = 2_500_000
TIMEOUT = 12
MONTH = {s: i for i, words in enumerate((
    "gener enero january", "febrer febrero february", "marc marzo march",
    "abril april", "maig mayo may", "juny junio june", "juliol julio july",
    "agost agosto august", "setembre septiembre september",
    "octubre october", "novembre noviembre november",
    "desembre diciembre december"), 1) for s in words.split()}
START = re.compile(r"\b(\d{1,2})\s+(?:(?:de\s+)|d['’])?([a-z]+)(?:\s+(?:de\s+)?(\d{4}))?\b")
HOUR = re.compile(r"\b([01]?\d|2[0-3])[:.]([0-5]\d)\b")
TOPICS = re.compile(r"filosof|tertulia|debat|discoforum|conferencia|xerrada|seminari|epistem|historia|lectur|taula rodona|pensament|col.loqui|cafes cientific")


def clean(x) -> str:
    return " ".join(str("" if x is None else x).replace("\u200b", "").split())


def excerpt(x) -> str:
    words = clean(x).split()
    return " ".join(words[:20]) + ("…" if len(words) > 20 else "")


def fold(x) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", clean(x).lower()) if not unicodedata.combining(c))


def txt(node) -> str:
    return clean(node.get_text(" ", strip=True)) if node else ""


def named_date(x, default_year=None) -> date | None:
    m = START.search(fold(x))
    if not m or m[2] not in MONTH or not (m[3] or default_year):
        return None
    try:
        return date(int(m[3] or default_year), MONTH[m[2]], int(m[1]))
    except ValueError:
        return None


def iso_local(x):
    value = clean(x)
    try:
        if len(value) == 10:
            return date.fromisoformat(value), ""
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo:
            dt = dt.astimezone(MADRID)
        return dt.date(), dt.strftime("%H:%M")
    except ValueError:
        return None, ""


def hours(x):
    return [f"{int(h):02d}:{m}" for h, m in HOUR.findall(clean(x))]


def labelled_hours(x):
    return [f"{int(h):02d}:{m or '00'}" for h, m in re.findall(
        r"\b([01]?\d|2[0-3])(?:[:.]([0-5]\d)|\s*h\b)", clean(x), re.I
    )]


def absolute(base, value, same_host=True):
    try:
        u = urlsplit(urljoin(base, value or ""))
        if (u.scheme != "https" or not u.hostname or u.username or u.password
                or (same_host and u.hostname != urlsplit(base).hostname)):
            return ""
        return urlunsplit(("https", u.netloc, u.path or "/", "", ""))
    except ValueError:
        return ""


def read(url, *, json_data=False):
    request = Request(url, headers={"User-Agent": "IntelectBCN-Radar/1.0 (public event listings)",
                                   "Accept": "application/json" if json_data else "text/html"})
    with urlopen(request, timeout=TIMEOUT) as response:
        if not absolute(url, response.url):
            raise ValueError("unexpected redirect host")
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("source exceeds maximum response size")
        encoding = response.headers.get_content_charset() or "utf-8"
        decoded = data.decode(encoding, errors="replace")
        if json_data:
            return json.loads(decoded)
    doc = BeautifulSoup(decoded, "html.parser")
    if doc.select_one("form#challenge-form, input[name='cf-turnstile-response'], #cf-challenge-running"):
        raise ValueError("access challenge")
    return doc


@dataclass(frozen=True)
class Event:
    source: str
    title: str
    url: str
    date: str
    time: str = ""
    end_time: str = ""
    venue: str = ""
    address: str = ""
    summary: str = ""
    format: str = ""
    language: str = ""
    price: str = ""
    registration: str = ""
    evidence: str = ""
    needs_review: bool = True


def make(source, title, url, day, **fields):
    if not (title and url and day):
        return None
    return Event(source, clean(title), url, day.isoformat(), **fields)


def json_nodes(item):
    if isinstance(item, list):
        for i in item:
            yield from json_nodes(i)
    elif isinstance(item, dict):
        yield item
        for key in ("@graph", "mainEntity", "itemListElement", "item"):
            if key in item:
                yield from json_nodes(item[key])


def ld_events(soup, url, name):
    records = []
    for script in soup.select("script[type='application/ld+json']"):
        try:
            block = json.loads(script.string or "")
        except (ValueError, TypeError):
            continue
        for j in json_nodes(block):
            kind = j.get("@type", [])
            kind = [kind] if isinstance(kind, str) else kind or []
            if not any(k in {"Event", "EducationEvent", "LiteraryEvent", "SocialEvent", "PublicationEvent"} for k in kind):
                continue
            if re.search(r"Event(?:Cancelled|Postponed|MovedOnline)\b", str(j.get("eventStatus", "")), re.I):
                continue
            d, t = iso_local(j.get("startDate"))
            ed, end = iso_local(j.get("endDate"))
            loc = j.get("location") or {}
            if not isinstance(loc, dict):
                loc = {}
            address = loc.get("address") or ""
            if isinstance(address, dict):
                address = ", ".join(filter(None, (clean(address.get("streetAddress")), clean(address.get("addressLocality")))))
            offers = j.get("offers") or {}
            if not isinstance(offers, dict):
                offers = {}
            price = (
                f"{clean(offers['price'])} {clean(offers.get('priceCurrency'))}".strip()
                if "price" in offers and offers["price"] is not None else ""
            )
            e = make(
                name, j.get("name"), absolute(url, j.get("url") or url), d, time=t,
                end_time=end if d == ed else "", venue=clean(loc.get("name")),
                address=clean(address), price=price,
                summary=excerpt(txt(BeautifulSoup(clean(j.get("description")), "html.parser"))),
                registration=absolute(url, offers.get("url"), same_host=False) if offers.get("url") else "",
                evidence="organizer JSON-LD Event",
            )
            if e:
                records.append(e)
    return records


def cards_ateneu(doc, base, start, end):
    return [
        e for a in doc.select("a[href*='/activitats/']")
        if (dt := txt(a.select_one("p.data"))) and
        (title := txt(a.select_one(".title"))) and
        (d := named_date(dt)) and start <= d <= end and
        (e := make("Ateneu Barcelonès", title, absolute(base, a["href"]), d,
                   time=hs[0] if (hs := hours(dt)) else "",
                   end_time=hs[1] if len(hs) > 1 else "",
                   venue=txt(a.select_one(".location")),
                   format=txt(a.select_one(".e-chip, .tipus")),
                   evidence="official agenda event card"))
    ]


def cards_canodrom(doc, base, start, end):
    records = []
    for a in doc.select("a.card__list[href*='/meetings/']"):
        title = txt(a.select_one(".card__list-title"))
        stamp = a.select_one("time[datetime]")
        if (not title or not TOPICS.search(fold(title)) or not stamp
                or stamp.select_one(".card__calendar-separator")):
            continue
        d, t = iso_local(stamp["datetime"])
        if d and start <= d <= end and (e := make(
            "Comunitat Canòdrom", title, absolute(base, a["href"]), d, time=t,
            evidence="public organizer meeting card; check venue and access",
        )):
            records.append(e)
    return records


def cards_ub(doc, base, start, end):
    records = []
    for card in doc.select("article.et_pb_post"):
        a = card.select_one("h2.entry-title a[href]")
        if not a or "cafes cientifics ub" not in fold(txt(a)):
            continue
        p = txt(card.select_one(".post-content-inner p"))
        parts = [clean(piece) for piece in p.split("|")]
        if len(parts) != 4 or fold(parts[0]) != "barcelona":
            continue
        try:
            d = datetime.strptime(parts[1], "%d/%m/%Y").date()
        except ValueError:
            continue
        if start <= d <= end:
            venue, _, address = parts[2].partition(" (")
            if e := make("Cafès Científics UB", txt(a), absolute(base, a["href"]), d,
                         venue=venue, address=address.rstrip(")"), summary=excerpt(parts[3]),
                         format="Col·loqui", evidence="university's public event card"):
                records.append(e)
    return records


def cccb_sessions(doc, base, start, end):
    range_text = txt(doc.select_one(".subhero-card-text span"))
    root_values = re.findall(r"\b20\d{2}\b", range_text)
    if len(root_values) != 2:
        return []
    first, last = (named_date(x) for x in re.split(r"\s+-\s+", range_text, maxsplit=1))
    if not first or not last:
        return []
    names = {}
    session_rx = re.compile(r"^(\d{1,2}\s+de\s+[^\d:]+):\s+(.+)$")
    for item in doc.select(".mp-user-content li"):
        match = session_rx.match(txt(item))
        if not match:
            continue
        for year in range(first.year, last.year + 1):
            d = named_date(match[1], year)
            if d and first <= d <= last:
                names[d] = clean(match[2]).rstrip(".")
    titles = doc.select("li .mp-listitem-title")
    records = []
    for t in titles:
        hs = hours(txt(t.parent.select_one(".mp-listitem-description")))
        if not hs:
            continue
        for year in range(first.year, last.year + 1):
            d = named_date(txt(t), year)
            if d not in names or not start <= d <= end:
                continue
            if e := make("CCCB · Tertulia Atómica", names[d], base, d, time=hs[0],
                         end_time=hs[1] if len(hs) > 1 else "", venue="CCCB",
                         format="Tertulia participativa", evidence="official cycle dates and session timetable"):
                records.append(e)
    return records


def cards_larc(doc, base, start, end):
    records = []
    for h in doc.select("h3"):
        a = h.select_one("a[href]")
        block = h.parent.parent if h.parent else None
        if not a or not block or not block.select_one(".wp-block-button__link"):
            continue
        dates = [d for p in block.select("p") if (d := named_date(txt(p)))]
        if len(set(dates)) != 1 or not start <= dates[0] <= end:
            continue
        room = txt(h.find_next_sibling("p"))
        e = make("Laboratori de Reflexió Cultural", txt(a), absolute(base, a["href"]),
                 dates[0], venue=room, evidence="organizer activity program")
        if e:
            records.append(e)
    return records


def get_tribe(base, name, start, end, predicate=None):
    query = urlencode({"start_date": start.isoformat(), "end_date": end.isoformat(), "per_page": 30})
    payload = read(base + "?" + query, json_data=True)
    if not isinstance(payload.get("events"), list):
        raise ValueError("missing public events list")
    records = []
    for row in payload["events"]:
        title = txt(BeautifulSoup(clean(row.get("title")), "html.parser"))
        if predicate and not predicate(title):
            continue
        d, t = iso_local(clean(row.get("start_date")).replace(" ", "T"))
        ed, et = iso_local(clean(row.get("end_date")).replace(" ", "T"))
        if not d or not start <= d <= end or row.get("status", "publish") != "publish":
            continue
        venue = row.get("venue") or {}
        if not isinstance(venue, dict):
            venue = {}
        # These calendars sometimes include conferences in other cities.
        city = fold(venue.get("city"))
        if city and city != "barcelona":
            continue
        e = make(name, title, absolute(base, row.get("url")), d,
                 time="" if row.get("all_day") else t,
                 end_time=et if ed == d and not row.get("all_day") else "",
                 venue=clean(venue.get("venue")), address=clean(venue.get("address")),
                 price=clean(row.get("cost")),
                 summary=excerpt(txt(BeautifulSoup(clean(row.get("description")), "html.parser"))),
                 evidence="official public Events Calendar API")
        if e:
            records.append(e)
    return records


def from_doc(url, parser, start, end):
    return parser(read(url), url, start, end)


def from_can_carol(start, end):
    base = "https://cancarol.cat/events/"
    home = read(base)
    links = []
    for a in home.select("a[href]"):
        title = txt(a)
        u = absolute(base, a["href"])
        if u.startswith(base) and u != base and title and TOPICS.search(fold(title)):
            links.append(u)
    links = list(dict.fromkeys(links))[:6]
    records, failures = [], 0
    for url in links:
        sleep(0.35)
        try:
            doc = read(url)
            for e in ld_events(doc, url, "Can Carol"):
                if not start.isoformat() <= e.date <= end.isoformat():
                    continue
                # Google's template links on this venue have conflicted with the displayed
                # local time. If Event data is date-only, take only an explicitly labelled hour.
                labelled = next((txt(el) for el in doc.select("strong")
                                 if fold(txt(el)).startswith(("horari:", "hora:"))), "")
                hs = labelled_hours(labelled)
                records.append(Event(**{**asdict(e), "time": e.time or (hs[0] if hs else ""),
                                        "end_time": e.end_time or (hs[1] if len(hs) > 1 else ""),
                                        "evidence": e.evidence + (" + labelled local hours" if hs else "")}))
        except (OSError, ValueError):
            failures += 1
    if links and failures == len(links):
        raise ValueError("all scoped detail pages unavailable")
    return records, ("partial" if failures else "ok"), f"{len(links)} detail pages attempted"


SOURCES = {
    "ateneu": ("https://ateneubcn.cat/programacio/", cards_ateneu),
    "canodrom": ("https://comunitat.canodrom.barcelona/meetings?locale=es", cards_canodrom),
    "cafes-ub": ("https://lanitdelarecerca.cat/", cards_ub),
    "larc": ("https://larc.cat/es/", cards_larc),
    "tertulia-atomica": ("https://www.cccb.org/es/w/actividades/tertulia-atomica", cccb_sessions),
}
TRIBE = {
    "biap": ("https://biap.ub.edu/wp-json/tribe/events/v1/events", "BIAP", None),
    "ateneu-enciclopedic": ("https://ateneuenciclopedicpopular.org/wp-json/tribe/events/v1/events",
                            "Ateneu Enciclopèdic Popular", lambda s: bool(TOPICS.search(fold(s)))),
}
WATCH = {
    "begudes-official": "https://begudesambclasse.cat/",
    "deep-dive-lectures": "https://www.deepdive-lectures.com/",
    "la-sobretaula": "https://lasobretaula.substack.com/p/sobre-nosaltres",
    "club-cronopios": "https://www.atrapalo.com/entradas/debate-filosofico_e4947045/",
    "begudes-amb-classe": "https://www.instagram.com/begudesambclasse/",
    "cafe-continental": "https://ateneubcn.cat/tertulies/cafe-continental/",
    "nits-de-pagines": "https://ateneubcn.cat/tertulies/nits_pagines/",
    "ai-socratic": "https://aisocratic.org/events",
    "pint-of-science": "https://pintofscience.es/events/barcelona/",
    "socrates-cafe": "https://www.meetup.com/es-es/socrates-cafe-barcelona/",
    "growth-lab": "https://growth-lab.live/",
}


def collect(start, end):
    jobs = {k: (url, partial(from_doc, url, parser, start, end))
            for k, (url, parser) in SOURCES.items()}
    jobs.update({k: (url, partial(get_tribe, url, title, start, end, p))
                 for k, (url, title, p) in TRIBE.items()})
    jobs["can-carol"] = ("https://cancarol.cat/events/", partial(from_can_carol, start, end))

    def run(job):
        key, (url, func) = job
        try:
            data = func()
            events, status, note = data if isinstance(data, tuple) else (data, "ok", "")
            if not events and status == "ok":
                status = "no_dated_candidates"
            return events, {"id": key, "url": url, "status": status, "count": len(events), "note": note}
        except (OSError, ValueError, UnicodeError) as error:
            return [], {"id": key, "url": url, "status": "unavailable", "count": 0,
                        "note": clean(error)[:160]}

    all_events, status = {}, []
    with ThreadPoolExecutor(max_workers=4) as executor:
        for records, source in executor.map(run, jobs.items()):
            status.append(source)
            for e in records:
                all_events[(e.url, e.date, e.time, fold(e.title))] = asdict(e)
    status += [{"id": key, "url": url, "status": "manual_watch", "count": 0}
               for key, url in WATCH.items()]
    return {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "window": {"starts": start.isoformat(), "ends": end.isoformat(), "tz": "Europe/Madrid"},
        "candidates": sorted(all_events.values(), key=lambda e: (e["date"], e["time"], e["title"])),
        "sources": status,
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--date", type=date.fromisoformat, default=datetime.now(MADRID).date())
    cli.add_argument("--days", type=int, default=45)
    cli.add_argument("--output", type=Path)
    args = cli.parse_args()
    if not 1 <= args.days <= 90:
        cli.error("--days must be between 1 and 90")
    result = collect(args.date, args.date + timedelta(days=args.days - 1))
    body = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        args.output.write_text(body, encoding="utf-8")
    else:
        print(body, end="")


if __name__ == "__main__":
    main()

