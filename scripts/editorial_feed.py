"""Validate (and tidy) the editorial events file written by the research agent.

The scheduled research agent searches the web for public talks, debates, reading
clubs and science events in Barcelona, checks each one on the organiser's own
page, and writes `editorial-events.json`. This script is the gate before that
file is pushed to the `intelect-editorial` data branch that the app reads.

    python scripts/editorial_feed.py --check FILE            # validate only
    python scripts/editorial_feed.py --tidy FILE --today D   # drop past rows, sort, then validate
"""

from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit

VERSION = 1
WINDOW_DAYS = 120
MAX_EVENTS = 250
MAX_BYTES = 400_000
KINDS = {"lectura", "cineforo", "dialogo", "laboratorio", "charla", "proyeccion", "taller", "congreso"}
TOPICS = {
    "Literatura", "Política e historia", "Filosofía", "Cine y medios", "IA y datos", "Ingeniería",
    "Empresa y producto", "Ciencia", "Ciudad y arquitectura", "Arte y fotografía", "Economía",
    "Ciencia y sociedad", "Arte y sociedad", "Economía e historia", "Música y sonido",
    "Política y economía", "Ideas y cultura",
}
# Barcelona and the nearby towns the app already covers (Hospitalet, Badalona, Sant Cugat edge).
LAT, LNG = (41.30, 41.50), (2.04, 2.26)
TIME_RE = re.compile(r"(?:[01]\d|2[0-3]):[0-5]\d\Z")
DAY_RE = re.compile(r"\d{4}-\d{2}-\d{2}\Z")
ID_RE = re.compile(r"[a-z0-9][a-z0-9-]{2,80}\Z")
FEED_KEYS = {"schema_version", "generated_at", "timezone", "window", "events"}
EVENT_KEYS = {"id", "date", "time", "end_time", "title", "organizer", "kind", "topic", "venue",
              "language", "price", "summary", "url", "verified_on"}
OPTIONAL_KEYS = {"booking_url"}
VENUE_KEYS = {"name", "address", "area", "lat", "lng"}


def text(value, limit, *, required=True):
    if not isinstance(value, str):
        raise ValueError("text field must be a string")
    clean = " ".join(unicodedata.normalize("NFC", value).split())
    if clean != value:
        raise ValueError(f"untidy whitespace in {value[:40]!r}")
    if any(c in "<>" or unicodedata.category(c) in {"Cc", "Cf"} for c in value):
        raise ValueError(f"markup or control characters in {value[:40]!r}")
    if len(value) > limit or (required and not value):
        raise ValueError(f"text missing or longer than {limit}: {value[:40]!r}")
    return value


def https_url(value):
    if not isinstance(value, str) or len(value) > 500:
        raise ValueError("url must be a string")
    u = urlsplit(value)
    if u.scheme != "https" or not u.hostname or u.username or u.password or u.port:
        raise ValueError(f"url must be plain https: {value!r}")
    if re.search(r"(?:^|/)(?:login|signin|sign-in|account|admin)(?:/|$)", u.path, re.I):
        raise ValueError(f"private or login url: {value!r}")
    return value


def day(value):
    if not isinstance(value, str) or not DAY_RE.fullmatch(value):
        raise ValueError(f"bad date {value!r}")
    return date.fromisoformat(value)


def validate(feed, *, today=None):
    if not isinstance(feed, dict) or set(feed) != FEED_KEYS or feed["schema_version"] != VERSION:
        raise ValueError("unknown editorial feed format")
    if feed["timezone"] != "Europe/Madrid":
        raise ValueError("timezone must be Europe/Madrid")
    stamp = datetime.fromisoformat(feed["generated_at"])
    if not stamp.tzinfo:
        raise ValueError("generated_at needs a timezone")
    win = feed["window"]
    if not isinstance(win, dict) or set(win) != {"start", "end"}:
        raise ValueError("window must have start and end")
    start, end = day(win["start"]), day(win["end"])
    if today and start != today:
        raise ValueError(f"window must start today ({today})")
    if not 6 <= (end - start).days <= WINDOW_DAYS:
        raise ValueError("window must cover between 7 days and four months")
    events = feed["events"]
    if not isinstance(events, list) or len(events) > MAX_EVENTS:
        raise ValueError("events must be a list of at most %d" % MAX_EVENTS)
    ids, slots = set(), set()
    for e in events:
        if not isinstance(e, dict) or not EVENT_KEYS <= set(e) <= EVENT_KEYS | OPTIONAL_KEYS:
            raise ValueError(f"event fields must be exactly {sorted(EVENT_KEYS)}: {str(e)[:80]}")
        where = f"event {e.get('id')!r}"
        try:
            if not isinstance(e["id"], str) or not ID_RE.fullmatch(e["id"]) or e["id"] in ids:
                raise ValueError("id must be a unique lowercase slug")
            d = day(e["date"])
            if not start <= d <= end:
                raise ValueError("date outside window")
            if not TIME_RE.fullmatch(e["time"]) or (e["end_time"] and (not TIME_RE.fullmatch(e["end_time"]) or e["end_time"] <= e["time"])):
                raise ValueError("time must be HH:MM and end_time empty or later")
            text(e["title"], 200)
            text(e["organizer"], 140)
            if e["kind"] not in KINDS or e["topic"] not in TOPICS:
                raise ValueError("kind/topic not in the allowed lists")
            v = e["venue"]
            if not isinstance(v, dict) or set(v) != VENUE_KEYS:
                raise ValueError("venue needs name, address, area, lat, lng")
            text(v["name"], 140)
            text(v["address"], 160, required=False)
            text(v["area"], 60, required=False)
            if v["lat"] is not None or v["lng"] is not None:
                if not all(isinstance(x, (int, float)) for x in (v["lat"], v["lng"])) \
                        or not (LAT[0] <= v["lat"] <= LAT[1] and LNG[0] <= v["lng"] <= LNG[1]):
                    raise ValueError("coordinates outside Barcelona (or set both to null)")
            text(e["language"], 60, required=False)
            text(e["price"], 160, required=False)
            text(e["summary"], 300, required=False)
            https_url(e["url"])
            if "booking_url" in e:
                https_url(e["booking_url"])
            if day(e["verified_on"]) > (today or end):
                raise ValueError("verified_on is in the future")
            slot = (e["date"], e["time"], re.sub(r"\W+", "", e["title"].casefold()))
            if slot in slots:
                raise ValueError("duplicate date/time/title")
        except (ValueError, TypeError, KeyError) as err:
            raise ValueError(f"{where}: {err}") from None
        ids.add(e["id"])
        slots.add(slot)
    return feed


def unwanted(e):
    """The reader's profile (data/profile.json): formats, topics, platforms and title keywords."""
    try:
        from source_registry import load_profile, load_editorial_profile, fold
    except ImportError:
        from scripts.source_registry import load_profile, load_editorial_profile, fold
    kinds, topics, hosts = load_editorial_profile()
    _, exclude = load_profile()
    host = (urlsplit(str(e.get("url", ""))).hostname or "").lower()
    return (e.get("kind") in kinds or e.get("topic") in topics or host in hosts
            or bool(exclude and exclude.search(fold(e.get("title", "")))))


def tidy(feed, today):
    """Drop past events and anything outside the reader's profile, reset the window, sort."""
    end = today + timedelta(days=WINDOW_DAYS - 1)
    feed["window"] = {"start": today.isoformat(), "end": end.isoformat()}
    feed["events"] = sorted(
        (e for e in feed.get("events", []) if isinstance(e, dict)
         and today.isoformat() <= str(e.get("date", "")) <= end.isoformat() and not unwanted(e)),
        key=lambda e: (e["date"], e["time"], e["title"]))
    return feed


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = cli.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", type=Path)
    mode.add_argument("--tidy", type=Path)
    cli.add_argument("--today", type=date.fromisoformat, help="Europe/Madrid date; defaults to now")
    args = cli.parse_args()
    from zoneinfo import ZoneInfo
    today = args.today or datetime.now(ZoneInfo("Europe/Madrid")).date()
    path = args.check or args.tidy
    raw = path.read_bytes()
    if len(raw) > MAX_BYTES:
        raise ValueError("file too large")
    feed = json.loads(raw)
    if args.tidy:
        feed = tidy(feed, today)
        validate(feed, today=today)
        path.write_text(json.dumps(feed, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    else:
        validate(feed, today=today)
    n = len(feed["events"])
    week = sum(e["date"] <= (today + timedelta(days=6)).isoformat() for e in feed["events"])
    print(f"Valid editorial feed: {n} events, {week} in the next 7 days, window {feed['window']['start']} to {feed['window']['end']}.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as err:
        print(f"Editorial feed rejected: {err}", file=sys.stderr)
        raise SystemExit(1)
