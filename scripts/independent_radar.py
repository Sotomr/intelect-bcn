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
TIMEOUT = 15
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


def read(url, *, json_data=False, calendar_data=False):
    request = Request(url, headers={"User-Agent": "VivereEtCogitareBCN-Radar/1.0 (public event listings)",
                                   "Accept": "text/calendar" if calendar_data else "application/json" if json_data else "text/html"})
    with urlopen(request, timeout=TIMEOUT) as response:
        if not absolute(url, response.url):
            raise ValueError("unexpected redirect host")
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("source exceeds maximum response size")
        if calendar_data:
            return data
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
    speakers: str = ""
    door_time: str = ""
    ticket_status: str = ""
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
            if fold(loc.get("name")).startswith(("venue to be announced", "venue tba", "lugar por anunciar")):
                loc = {**loc, "name": ""}
            people = j.get("performer") or []
            people = people if isinstance(people, list) else [people]
            who = ", ".join(clean(x.get("name")) for x in people if isinstance(x, dict) and clean(x.get("name")))
            dd, door = iso_local(j.get("doorTime"))
            lang = j.get("inLanguage")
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
                address=clean(address), price=price, speakers=who, door_time=door if dd == d else "",
                language=clean(lang) if isinstance(lang, str) else "",
                ticket_status=clean(offers.get("availability")).split("/")[-1],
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
    # Surface the organizer’s own reservation link; the public feed validates it.
    links = doc.select('a[href^="https://entrades.cccb.org/muslinkIV/index.jsp?"]')
    registration = next((a["href"] for a in links if "codiActiv=" in a["href"]), "")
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
                         registration=registration, format="Tertulia participativa",
                         evidence="official cycle dates and session timetable"):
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


def cards_tribe_aep(doc, base, start, end):
    """The organizer's REST route can 404 while its Events Calendar HTML is public."""
    if not doc.select_one(".tribe-events-calendar-list, .tribe-events-calendar-latest-past"):
        raise ValueError("AEP events calendar structure not found")
    records = []
    for card in doc.select("article.tribe-events-calendar-list__event"):
        a = card.select_one("a.tribe-events-calendar-list__event-title-link[href]")
        stamp = card.select_one("time.tribe-events-calendar-list__event-datetime[datetime]")
        title = txt(a)
        if not a or not stamp or not TOPICS.search(fold(title)):
            continue
        d, machine_time = iso_local(stamp["datetime"])
        if not d or not start <= d <= end:
            continue
        hs = hours(txt(stamp))
        if e := make("Ateneu Enciclopèdic Popular", title, absolute(base, a["href"]), d,
                     time=machine_time or (hs[0] if hs else ""),
                     end_time=hs[1] if len(hs) > 1 else "",
                     venue=txt(card.select_one(".tribe-events-calendar-list__event-venue-title")),
                     address=txt(card.select_one(".tribe-events-calendar-list__event-venue-address")),
                     summary=excerpt(txt(card.select_one(".tribe-events-calendar-list__event-description"))),
                     evidence="official Events Calendar HTML event card"):
            records.append(e)
    return records


def cards_deep_dive(doc, base, start, end):
    events = ld_events(doc, base, "Deep Dive Lectures")
    if not events and not doc.select_one("a[href*='luma.com/']"):
        raise ValueError("Deep Dive organizer event structure not found")
    return [Event(**{**asdict(e), "format": "Bar lecture + Q&A",
                     "evidence": "organizer JSON-LD Event with official ticket link"})
            for e in events if start.isoformat() <= e.date <= end.isoformat()]


# Convert only the organizer's array-of-flat-object literals. Never execute site JavaScript,
# use DOM evaluation, process private social pages, or accept an unrecognized literal shape.
JS_TOKEN = re.compile(r'\s*(?:"(?:\\.|[^"\\])*"|[A-Za-z_]\w*|[0-9]+|[][{}:,])')
BEGUDES_TICKETS = "https://ticketing.cat/begudes-amb-classe-begudes-amb-classe/"


def begudes_records(doc):
    block = next((str(s.string) for s in doc.select("script:not([src])")
                  if s.string and re.search(r"\bconst\s+SESSIONS\s*=", s.string)), "")
    if not block:
        raise ValueError("Begudes organizer SESSIONS source missing")
    m = re.search(r"\bconst\s+SESSIONS\s*=\s*(\[[\s\S]*?^\s*\])\s*;", block, re.M)
    if not m:
        raise ValueError("unsupported Begudes SESSIONS structure")
    literal, tokens, pos = m[1], [], 0
    while pos < len(literal):
        tok = JS_TOKEN.match(literal, pos)
        if not tok:
            raise ValueError("unknown token in public Begudes schedule")
        raw = tok[0].strip()
        tokens.append(raw)
        pos = tok.end()
    serialized = []
    for i, t in enumerate(tokens):
        after = tokens[i + 1] if i + 1 < len(tokens) else None
        if t == "," and after in ("]", "}"):
            continue
        if after == ":" and re.fullmatch(r"[A-Za-z_]\w*", t):
            t = json.dumps(t)
        serialized.append(t)
    rows = json.loads("".join(serialized))
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        raise ValueError("Begudes schedule did not contain event records")
    return rows


def cards_begudes(doc, base, start, end):
    records = []
    for row in begudes_records(doc):
        d, _ = iso_local(row.get("data"))
        registration = absolute(base, row.get("entrades"), same_host=False)
        if not d or not start <= d <= end or not registration.startswith(BEGUDES_TICKETS):
            continue
        ts = hours(row.get("hora"))
        ds = hours(row.get("portes"))
        if e := make("Begudes amb Classe", row.get("titol"), registration, d,
                     time=ts[0] if ts else "", door_time=ds[0] if ds else "",
                     speakers=clean(row.get("ponent")), venue=clean(row.get("local")),
                     address=clean(row.get("adreca")), price=clean(row.get("preu")),
                     format="Classe magistral en un bar", language="ca",
                     registration=registration,
                     ticket_status="SoldOut" if row.get("exhaurit") is True else "",
                     evidence="organizer's public announced SESSIONS literal + Ticketing.cat URL"):
            records.append(e)
    return records


def from_doc(url, parser, start, end):
    return parser(read(url), url, start, end)


UB_SUFFIX = re.compile(r"\s*\(\s*caf[eè]s\s+cient[ií]fics\s+ub\s*\)\s*$", re.I)
UB_HOUR = re.compile(r"data i hora\s*:?\s*(\d{1,2})/(\d{1,2})/(\d{4})\s+a les\s+([01]?\d|2[0-3])[:.]([0-5]\d)")


def from_cafes_ub(start, end):
    """Listing cards carry only the date; the detail page states the starting hour."""
    base = "https://lanitdelarecerca.cat/"
    cards = cards_ub(read(base), base, start, end)[:8]
    records, failures = [], 0
    for e in cards:
        sleep(0.35)
        try:
            m = UB_HOUR.search(fold(txt(read(e.url))))
        except (OSError, ValueError):
            failures += 1
            continue
        if not m:
            continue
        try:
            same_day = date(int(m[3]), int(m[2]), int(m[1])).isoformat() == e.date
        except ValueError:
            same_day = False
        if same_day:
            records.append(Event(**{**asdict(e), "title": UB_SUFFIX.sub("", e.title),
                                    "time": f"{int(m[4]):02d}:{m[5]}",
                                    "evidence": e.evidence + " + detail page date and hour"}))
    if cards and failures == len(cards):
        raise ValueError("all scoped detail pages unavailable")
    return records, ("partial" if failures else "ok"), f"{len(cards)} detail pages attempted"


# CCCB publishes a single calendar for exhibitions, cinema, paid courses and talks.
# Keep open talks, debates, lectures and reading clubs; leave multi-session courses out.
CCCB_KEEP = re.compile(r"debat|conferenc|institut d.humanitats$|klub de lectura|club de lectura|pensament critic|lectura")
CCCB_SKIP = re.compile(r"curs|taller|audiovisual|xcentric|festival|visit|exposic|familie|infant")
CCCB_SESSION = re.compile(r"(\d{1,2})\s+(?:de\s+|d['’])?([a-z]+)(?:\s+(?:de\s+)?\d{4})?,?\s+([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s*h)?(?:\s*-\s*([01]?\d|2[0-3])[:.]([0-5]\d))?")
CCCB_ONLY_HOURS = re.compile(r"^\s*([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s*h)?(?:\s*-\s*([01]?\d|2[0-3])[:.]([0-5]\d))?")


def cccb_calendar(doc, base, start, end, screenings=False):
    """Talks and debates; with screenings=True, the Xcèntric film sessions instead
    (kept later only when the filmmaker is present)."""
    month, rows = None, []
    for node in doc.find_all(["h2", "div"]):
        if node.name == "h2":
            parts = fold(txt(node)).split()
            if len(parts) >= 2 and parts[0] in MONTH and parts[-1].isdigit():
                month = (int(parts[-1]), MONTH[parts[0]])
            continue
        if "agenda-card-row" not in (node.get("class") or []) or not month:
            continue
        try:
            d = date(month[0], month[1], int(txt(node.select_one(".agenda-card-date-num")) or "0"))
        except ValueError:
            continue
        if not start <= d <= end:
            continue
        for a in node.select("a[href*='/ca/w/activitats/']"):
            title = clean(a.get("title")) or txt(a.select_one(".agenda-card-title"))
            label = fold(txt(a.select_one(".agenda-card-pretitle")))
            url = absolute(base, a.get("href"))
            if screenings:
                if title and url and "xcentric" in label:
                    rows.append((d, title, url))
            elif (title and url and CCCB_KEEP.search(label) and not CCCB_SKIP.search(label)
                    and "tertulia atomica" not in fold(title)):
                rows.append((d, title, url))
    return list(dict.fromkeys(rows))


def cccb_session(doc, day):
    """Find the start/end hour stated for this exact day in the activity's 'Data i horari' block."""
    body = fold(txt(doc))
    i = body.find("data i horari")
    if i < 0:
        return "", ""
    block = re.split(r"\b(?:preus?|inscripci|espai\s*:|idioma\s*:|mes informacio)", body[i + 13:i + 1500])[0]
    for m in CCCB_SESSION.finditer(block):
        if m[2] in MONTH and MONTH[m[2]] == day.month and int(m[1]) == day.day:
            return f"{int(m[3]):02d}:{m[4]}", (f"{int(m[5]):02d}:{m[6]}" if m[5] else "")
    only = CCCB_ONLY_HOURS.match(block)
    if only and not CCCB_SESSION.search(block):
        return f"{int(only[1]):02d}:{only[2]}", (f"{int(only[3]):02d}:{only[4]}" if only[3] else "")
    return "", ""


def from_cccb(start, end):
    base = "https://www.cccb.org/ca/calendari"
    calendar = read(base)
    rows = cccb_calendar(calendar, base, start, end)
    films = set(cccb_calendar(calendar, base, start, end, screenings=True)[:20])
    pages, records, failures = {}, [], 0
    for d, title, url in rows[:70] + sorted(films):
        if url not in pages:
            pages[url] = None
            for attempt in range(2):
                sleep(0.3 if not attempt else 2.0)
                try:
                    pages[url] = read(url)
                    break
                except (OSError, ValueError):
                    continue
            if pages[url] is None:
                failures += 1
        doc = pages[url]
        if doc is None:
            continue
        if (d, title, url) in films and not re.search(r"amb la presencia|en presencia|amb el cineasta|amb la cineasta|col.loqui",
                                                       fold(txt(doc))):
            continue  # an ordinary screening, not a session with the filmmaker
        hh, until = cccb_session(doc, d)
        if hh and (e := make("CCCB", title, url, d, time=hh, end_time=until if until > hh else "",
                             venue="CCCB", evidence="official CCCB calendar + activity timetable")):
            records.append(e)
    if pages and failures == len(pages):
        raise ValueError("all scoped CCCB activity pages unavailable")
    return records, ("partial" if failures else "ok"), f"{len(pages)} activity pages attempted"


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


ITNIG_CALENDAR = "https://itnig.net/api/events/calendar/?locale=es"


def itnig_calendar(calendar, start, end):
    records, invalid = [], 0
    for component in calendar.walk("VEVENT"):
        if clean(component.get("STATUS")).upper() == "CANCELLED":
            continue
        begins = getattr(component.get("DTSTART"), "dt", None)
        if not isinstance(begins, datetime) or begins.tzinfo is None:
            invalid += 1
            continue
        begins = begins.astimezone(MADRID)
        if not start <= begins.date() <= end:
            continue
        title = clean(component.get("SUMMARY"))
        url = absolute(ITNIG_CALENDAR, str(component.get("URL") or ""))
        if not url or not re.fullmatch(r"/events/(?:ev_\d+|[\da-fA-F-]{36})/?", urlsplit(url).path) or not title:
            invalid += 1
            continue
        venue = clean(component.get("LOCATION"))
        if not re.search(r"\bbarcelona\b|\bitnig caf[eé]\b|\bpujades\b", venue, re.I):
            continue  # The organizer also has non-Barcelona and online listings.
        finish = getattr(component.get("DTEND"), "dt", None)
        finish = finish.astimezone(MADRID) if isinstance(finish, datetime) and finish.tzinfo else None
        e = make("Itnig", title, url, begins.date(), time=begins.strftime("%H:%M"),
                 end_time=finish.strftime("%H:%M") if finish and finish.date() == begins.date() and finish > begins else "",
                 venue=venue, registration=url, evidence="Official Itnig calendar subscription")
        if e:
            records.append(e)
    return records, ("partial" if invalid else "ok"), f"{invalid} malformed calendar entries"


def from_itnig(start, end):
    from icalendar import Calendar
    payload = read(ITNIG_CALENDAR, calendar_data=True)
    return itnig_calendar(Calendar.from_ical(payload), start, end)


ICREA_AGENDA = "https://www.icrea.cat/agenda/"
CRM_AGENDA = "https://www.crm.cat/events-calendar/"
URANIA_AGENDA = ("https://ajuntament.barcelona.cat/ccivics/vil.laurania/"
                 "l/13/4320/activitats-de-divulgacio-cientifica")


def icrea_links(doc, start, end):
    rows = {}
    for card in doc.select(".col-text"):
        title = card.select_one("a[href] > h2")
        try:
            d = datetime.strptime(txt(card.select_one(".date")), "%d %b %Y").date()
        except ValueError:
            d = named_date(txt(card.select_one(".date")))
        if not title or not d or not start <= d <= end:
            continue
        url = absolute(ICREA_AGENDA, title.parent.get("href"))
        if url and re.fullmatch(r"/[a-z0-9-]+/?", urlsplit(url).path):
            rows[url] = (d, txt(title))
    return rows


def icrea_detail(doc, url, day, title):
    when = txt(doc.select_one(".page-when p"))
    venue = txt(doc.select_one(".page-where-map p"))
    hm = labelled_hours(when)
    if (named_date(when.replace(",", " ")) != day or not hm
            or not re.search(r"\bBarcelona\b", venue, re.I)):
        return None
    return make("ICREA", title, url, day, time=hm[0], venue=venue,
                evidence="official agenda and dated colloquium detail")


def from_icrea(start, end):
    links = icrea_links(read(ICREA_AGENDA), start, end)
    records, missed = [], 0
    for url, (day, title) in list(links.items())[:12]:
        try:
            e = icrea_detail(read(url), url, day, title)
        except (OSError, ValueError):
            e = None
        if e:
            records.append(e)
        else:
            missed += 1
    return records, ("partial" if missed else "ok"), f"{missed} missing detail schedules"


def crm_links(doc, start, end):
    rows = {}
    for card in doc.select(".element-wrapper .top-content"):
        a = card.select_one("a[href]")
        if not a:
            continue
        url = absolute(CRM_AGENDA, a.get("href"))
        if not url or not re.fullmatch(r"/[a-z0-9-]+/?", urlsplit(url).path):
            continue
        days = [datetime.strptime(m, "%B %d, %Y").date()
                for m in re.findall(r"(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}",
                                    txt(card.select_one(".date")))]
        if days and days[0] <= end and days[-1] >= start:
            rows[url] = (days[0], days[-1], txt(a))
    return rows


CRM_HOME = re.compile(r"(?:Venue\s*:?\s*(?:Auditorium\s*)?|Auditorium\s*,\s*)Centre de Recerca Matem[àa]tica", re.I)
CRM_VENUE = re.compile(r"\bVenue\s*:?\s*([^\n]{3,90}?)(?=\s+(?:Room|On-site|Online|Registration|Ctra|Carrer|C/|Edifici)\b|$)")


CRM_FME = "FME-UPC, Edifici U, Carrer de Pau Gargallo, 14, Barcelona"
CRM_ROOM = re.compile(r"\b(?:room|aula)\s*:?\s*([A-Z]?\d{1,4}(?:[.-]\d+)?[A-Z]?)\b", re.I)


def crm_venue(text):
    """Match the venue block, not speaker affiliations or the organiser's footer."""
    for heading in re.finditer(r"\bVenue\b\s*:?\s*", text, re.I):
        block = fold(text[heading.end():heading.end() + 230])
        if (re.search(r"\bfme\b", block) and re.search(r"\bupc\b", block)
                and re.search(r"pau gargallo,?\s+14\b", block)):
            return CRM_FME
    if CRM_HOME.search(text):
        return "Centre de Recerca Matemàtica, Bellaterra"
    named = CRM_VENUE.search(text)
    if named and re.search(r"barcelona|\biec\b|institut d.estudis|\bub\b|\bupc\b|\bupf\b", named[1], re.I):
        return clean(named[1])
    # Never turn an unparsed or out-of-area venue into a trip to Bellaterra.
    return None if re.search(r"\b(?:Venue|VENUE)\b", text) else "Centre de Recerca Matemàtica, Bellaterra"


def crm_grid(doc, url, event_start, event_end, title, start, end):
    records = []
    venue = crm_venue(txt(doc))
    if venue is None:
        return records
    for day in doc.select("#schedule .crm-v3-day"):
        label = txt(day.select_one("h3"))
        candidates = [named_date(label, year) for year in range(event_start.year, event_end.year + 1)]
        matching = [d for d in candidates if d and event_start <= d <= event_end and start <= d <= end]
        if len(set(matching)) != 1:
            continue
        d = matching[0]
        for slot in day.select(".crm-v3-slot:not(.is-break):not(.crm-v3-dup)"):
            hm = hours(txt(slot.select_one(".crm-v3-time")))
            session = txt(slot.select_one(".crm-v3-session strong"))
            if not hm or not session:
                continue
            room = CRM_ROOM.search(txt(slot))
            slot_venue = f"{venue} · Aula {room[1]}" if room and not CRM_ROOM.search(venue) else venue
            full_title = f"{title}: {session}" if fold(session) != fold(title) else title
            e = make("Centre de Recerca Matemàtica", full_title, url, d, time=hm[0],
                     end_time=hm[1] if len(hm) == 2 else "",
                     venue=slot_venue,
                     evidence="official CRM venue calendar and individual timetable slot")
            if e:
                records.append(e)
    return records


def from_crm(start, end):
    links = crm_links(read(CRM_AGENDA), start, end)
    records, failed = [], 0
    for url, (a, b, title) in list(links.items())[:25]:
        try:
            sleep(.25)
            records.extend(crm_grid(read(url), url, a, b, title, start, end))
        except (OSError, ValueError):
            failed += 1
    return records, ("partial" if failed else "ok"), f"{failed} failed detail fetches"


ICCUB_EVENTS = "https://icc.ub.edu/events"
ICCUB_KEEP = re.compile(r"colloquium|seminar|conference|winter meeting|lecture|talk", re.I)


def iccub_links(doc, start, end):
    """Listing cards carry the type label and an exact UTC start in <time datetime>."""
    rows = {}
    for card in doc.select(".node--type-event"):
        a = card.select_one("a.stretched-link[href]")
        stamp = card.select_one("time[datetime]")
        label = txt(card.select_one(".field-group-title span"))
        if not a or not stamp or not ICCUB_KEEP.search(label):
            continue
        try:
            begins = datetime.fromisoformat(stamp["datetime"].replace("Z", "+00:00")).astimezone(MADRID)
        except ValueError:
            continue
        url = absolute(ICCUB_EVENTS, a.get("href"))
        if url and re.fullmatch(r"/event/[a-z0-9-]+/?", urlsplit(url).path) and start <= begins.date() <= end:
            rows[url] = (begins, txt(a), label)
    return rows


def iccub_place(doc):
    for field in doc.select(".field--label-inline, .field--label-above"):
        if fold(txt(field.select_one(".field__label"))) in ("place", "room", "venue"):
            return clean(txt(field.select_one(".field__item")).replace('"', ""))
    return ""


def from_iccub(start, end):
    links = iccub_links(read(ICCUB_EVENTS), start, end)
    records, missed = [], 0
    for url, (begins, title, label) in list(links.items())[:20]:
        try:
            sleep(.25)
            place = iccub_place(read(url))
        except (OSError, ValueError):
            missed += 1
            continue
        hybrid = re.search(r"room|sala|aula|floor|planta|facultat|faculty|building|edifici|pere pascual", place or "", re.I)
        if not place or (re.search(r"online|zoom|virtual|webinar", place, re.I) and not hybrid):
            continue  # In-person only; "Room 540 and via Zoom" is in person too.
        place = re.sub(r",?\s*(?:and\s+)?(?:via|on|by)\s+zoom\b.*$", "", place, flags=re.I).strip(" ,")
        room = re.sub(r",?\s*physics faculty\s*$", "", place, flags=re.I).strip(" ,")
        venue = (f"Facultat de Física UB, {room}"
                 if re.search(r"physics faculty|facultat de f|pere pascual|aula magna enric|fontser", place, re.I) else place)
        e = make("ICCUB", title, url, begins.date(), time=begins.strftime("%H:%M"), venue=venue,
                 format=label, evidence="official ICCUB agenda with exact start time and event page with room")
        if e:
            records.append(e)
    return records, ("partial" if missed else "ok"), f"{missed} failed detail fetches"


def urania_cards(doc, base, start, end):
    records = []
    for card in doc.select(".row-fluid.border2"):
        a = card.select_one("h2 a[href]")
        notice = card.select_one("p.notice")
        if not a or not notice or not notice.select_one(".icon-time") or not notice.select_one(".icon-calendar"):
            continue
        title = txt(a)
        if not re.search(r"xerrada|astronom|taula rodona|debat|col.loqui|seminari", fold(title)):
            continue
        url = absolute(base, a.get("href"))
        if not url or not re.fullmatch(r"/ccivics/vil\.laurania/p/\d+(?:/[a-z0-9-]+)?/?", urlsplit(url).path):
            continue
        line = txt(notice)
        if re.search(r"cancel.lad|anul.lad|susp[eè]s", fold(line + " " + title)):
            continue
        dates = re.findall(r"\b\d{1,2}/\d{1,2}/\d{4}\b", line)
        if len(dates) != 1:
            continue  # Do not infer occurrences from a date range.
        try:
            d = datetime.strptime(dates[0], "%d/%m/%Y").date()
        except ValueError:
            continue
        if not start <= d <= end:
            continue
        # The organizer labels times separately from dates, prices and signup.
        marker = notice.select_one(".icon-time")
        slot = clean(marker.next_sibling)
        m = re.fullmatch(r"(?:(?:de|a les)\s+)?([01]?\d|2[0-3])(?:[:.]([0-5]\d))?(?:\s+h)?(?:\s+a\s+(?:les\s+)?([01]?\d|2[0-3])(?:[:.]([0-5]\d))?)?\s*h?", fold(slot))
        if not m:
            continue
        hm = f"{int(m[1]):02d}:{m[2] or '00'}"
        until = f"{int(m[3]):02d}:{m[4] or '00'}" if m[3] else ""
        e = make("Vil·la Urània", title, url, d, time=hm, end_time=until,
                 venue="Centre Cívic Vil·la Urània", evidence="official civic centre science programme")
        if e:
            records.append(e)
    return records


SOURCES = {
    "villa-urania": (URANIA_AGENDA, urania_cards),
    "ateneu": ("https://ateneubcn.cat/programacio/", cards_ateneu),
    "begudes-official": ("https://begudesambclasse.cat/", cards_begudes),
    "ateneu-enciclopedic": ("https://ateneuenciclopedicpopular.org/activitats/llista/", cards_tribe_aep),
    "canodrom": ("https://comunitat.canodrom.barcelona/meetings?locale=es", cards_canodrom),
    "larc": ("https://larc.cat/es/", cards_larc),
    "tertulia-atomica": ("https://www.cccb.org/es/w/actividades/tertulia-atomica", cccb_sessions),
}
TRIBE = {
    "biap": ("https://biap.ub.edu/wp-json/tribe/events/v1/events", "BIAP", None),
}
WATCH = {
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


def builtin_jobs(start, end):
    """Hand-written parsers, keyed by source id: {id: (url, callable)}."""
    jobs = {k: (url, partial(from_doc, url, parser, start, end))
            for k, (url, parser) in SOURCES.items()}
    jobs.update({k: (url, partial(get_tribe, url, title, start, end, p))
                 for k, (url, title, p) in TRIBE.items()})
    jobs["can-carol"] = ("https://cancarol.cat/events/", partial(from_can_carol, start, end))
    jobs["cafes-ub"] = ("https://lanitdelarecerca.cat/", partial(from_cafes_ub, start, end))
    jobs["icrea"] = (ICREA_AGENDA, partial(from_icrea, start, end))
    jobs["crm"] = (CRM_AGENDA, partial(from_crm, start, end))
    jobs["cccb"] = ("https://www.cccb.org/ca/calendari", partial(from_cccb, start, end))
    jobs["iccub"] = (ICCUB_EVENTS, partial(from_iccub, start, end))
    return jobs


def collect(start, end):
    jobs = builtin_jobs(start, end)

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

