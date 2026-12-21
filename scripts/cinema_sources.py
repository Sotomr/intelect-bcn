"""Special film sessions at the cinemas the reader follows.

Only sessions that are an event, never ordinary showtimes:
- Filmoteca de Catalunya: sessions with guests (presentation or Q&A).
- Zumzeig: "sessions acompanyades" (marked * on the programme).
- Mooby Balmes: screenings tagged "Eventos" (pre-premieres, classics in VOSE).

Each adapter reads one public page that robots.txt allows; registry rows in
data/sources.json give the fetch and link policy like any other source.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
import json
import re
from urllib.parse import urljoin

try:
    from . import independent_radar as radar
except ImportError:
    import independent_radar as radar

KIDS = re.compile(r"infantil|kinosaure|filmoxica|centres educatius|familiar|nens|ninos", re.I)


def _in_range(d, start, end):
    return d is not None and start <= d <= end


def filmoteca(row, start, end):
    """Weekly agenda pages (?w=<Monday>); keep cards with a 'Convidats/des' note."""
    records, week = [], start - timedelta(days=start.weekday())
    while week <= end:
        page = radar.read(f"{row['url']}?w={week.isoformat()}")
        for card in page.select("div.card"):
            link = card.select_one(".titl a[href]")
            guest = card.select_one("button[onclick*='alert']")
            stamp = re.search(r"dates=(\d{8}T\d{6})Z", str(card))
            cycle = radar.txt(card.select_one(".text-alternative")) if card.select_one(".text-alternative") else ""
            if not link or not guest or not stamp or KIDS.search(cycle):
                continue
            note = re.search(r'alert\("([^"]{3,200})"', guest.get("onclick", ""))
            when = datetime.strptime(stamp.group(1), "%Y%m%dT%H%M%S").replace(tzinfo=timezone.utc).astimezone(radar.MADRID)
            if not _in_range(when.date(), start, end):
                continue
            title = radar.txt(link)
            extra = note.group(1).strip() if note else ""
            e = radar.make(row["organizer"], f"{title}: {extra}" if extra else title,
                           urljoin(row["url"], link["href"]), when.date(), time=when.strftime("%H:%M"),
                           venue="Filmoteca de Catalunya", address="Plaça de Salvador Seguí, 1-9",
                           evidence=f"Filmoteca weekly agenda, cycle {cycle}"[:200])
            if e:
                records.append(e)
        week += timedelta(days=7)
    return records


ZZ_SESSION = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{2})\s*\((\d{1,2}:\d{2})\)")


def zumzeig(row, start, end):
    """All-films page; keep sessions marked as accompanied (span.acompanyat)."""
    page = radar.read(row["url"])
    records, seen = [], set()
    for film in page.select("a.film[href]"):
        if any("infantil" in c for c in film.get("class", [])):
            continue
        title = radar.txt(film.select_one("h2.filmtitle")) if film.select_one("h2.filmtitle") else ""
        if not title or KIDS.search(title):
            continue
        for session in film.select("div.session"):
            if not session.select_one("span.acompanyat"):
                continue
            m = ZZ_SESSION.search(radar.txt(session))
            if not m:
                continue
            d = date(2000 + int(m.group(3)), int(m.group(2)), int(m.group(1)))
            key = (film["href"], d, m.group(4))
            if key in seen or not _in_range(d, start, end):
                continue
            seen.add(key)
            e = radar.make(row["organizer"], f"{title} (sessió acompanyada)", urljoin(row["url"], film["href"]), d,
                           time=m.group(4).zfill(5), venue="Zumzeig Cinecooperativa", address="Carrer de Béjar, 53",
                           evidence="Zumzeig programme, accompanied session")
            if e:
                records.append(e)
    return records


MOOBY_SKIP = re.compile(r"opera|ballet|concert|concierto|live viewing|en directe|en directo|paz mental|doblada", re.I)


def mooby(row, start, end):
    """Inline window.shops JSON; keep 'Eventos' screenings of this theatre."""
    page = radar.read(row["url"])
    raw = next((s.string for s in page.select("script") if s.string and "window.shops" in s.string), None)
    if not raw:
        raise ValueError("window.shops not found")
    shops, _ = json.JSONDecoder().raw_decode(raw[raw.index("{", raw.index("window.shops")):])
    shop = shops.get(str(row["theater_id"])) if isinstance(shops, dict) else None
    if not isinstance(shop, dict):
        raise ValueError("theatre missing from window.shops")
    slugs = {}
    for a in page.select("a.event[href]"):
        imdb = re.search(r"tt\d+", f"{a.get('x-ref', '')} {a.get('style', '')}")
        if imdb and re.fullmatch(r"[a-z0-9-]+", a["href"]):
            slugs.setdefault(imdb.group(0), a["href"])
    records = []
    for film in shop.get("events") or []:
        title = radar.clean(film.get("locale_title"))
        if "Eventos" not in str(film.get("keywords")) or not title or MOOBY_SKIP.search(f"{title} {film.get('keywords')}"):
            continue
        slug = slugs.get(film.get("imdbid"))
        link = urljoin(row["url"], "/" + slug) if slug else row["url"]
        for perf in film.get("performances") or []:
            try:
                when = datetime.strptime(str(perf.get("time")), "%Y%m%d%H%M%S")
            except ValueError:
                continue
            if not _in_range(when.date(), start, end):
                continue
            e = radar.make(row["organizer"], title, link, when.date(), time=when.strftime("%H:%M"),
                           venue="Mooby Balmes", address="Carrer de Balmes, 215",
                           evidence="Mooby programme, 'Eventos' screening")
            if e:
                records.append(e)
    return records


RUNNERS = {"filmoteca": filmoteca, "zumzeig": zumzeig, "mooby": mooby}
