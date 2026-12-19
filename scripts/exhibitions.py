"""Current and upcoming exhibitions in Barcelona's main museums and art centres.

Source: the Generalitat's open cultural agenda (Socrata dataset rhpv-yr4f), which
every major Barcelona museum feeds. Output: current-exhibitions.json on the data
branch, read by the web's "Exposicions" view and marked on the programme days
when an exhibition opens or closes.

Standard library only (the publisher validates this file without packages).
"""

from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlencode

try:
    from . import refresh_public_feed as feed
except ImportError:
    import refresh_public_feed as feed

VERSION = 1
SOURCE_ID = "gencat-agenda-bcn"
API = "https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json"
REMOTE = "https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/current-exhibitions.json"
URL_RE = re.compile(r"/ca/activitat\.html/\d+")
AHEAD_DAYS = 30          # also list exhibitions opening in the next month
MAX_SPAN_DAYS = 730      # longer runs are permanent collections, not exhibitions
MAX_STALE_DAYS = 7
MAX_ITEMS = 400
# Small venues dilute the list: keep museums, foundations and art centres.
SKIP_VENUES = re.compile(r"centre c[ií]vic|biblioteca|casal |centre cultural|artesania|casa elizalde|"
                         r"ateneu|esplai|escola|institut |hotel|restaurant|botiga|llibreria", re.I)
KEYS = {"id", "title", "venue", "start", "end", "url", "source_id"}
FILE_KEYS = {"schema_version", "checked_at", "timezone", "status", "exhibitions"}


def stable_id(url, start, end):
    return hashlib.sha256(f"{url}\x1f{start}\x1f{end}".encode()).hexdigest()[:20]


def query(today):
    last = today + timedelta(days=AHEAD_DAYS)
    return API + "?" + urlencode({
        "$where": ("comarca_i_municipi='agenda:ubicacions/barcelona/barcelones/barcelona'"
                   f" AND data_fi >= '{today.isoformat()}T00:00:00'"
                   f" AND data_inici <= '{last.isoformat()}T23:59:59'"
                   " AND tags_categor_es like '%exposicions%'"),
        "$select": "codi,denominaci,data_inici,data_fi,espai",
        "$order": "data_fi",
        "$limit": "2000",
    })


PREFIX = re.compile(r"^exposici[oó]n?\s*[:\-–]?\s*", re.I)
QUOTED = re.compile(r"[\"«“]([^\"«»“”]+)[\"»”]")


def tidy_title(title):
    """'Exposició "Sim, el dibuix i la guerra"' -> 'Sim, el dibuix i la guerra'."""
    rest = PREFIX.sub("", title)
    if rest != title:
        m = QUOTED.fullmatch(rest)
        rest = m.group(1) if m else rest
    return rest.strip() or title


def rows_to_exhibitions(rows, today):
    out, seen = [], set()
    for r in rows if isinstance(rows, list) else []:
        if not isinstance(r, dict):
            continue
        title = tidy_title(feed.text(r.get("denominaci"), 200))
        venue = feed.text(r.get("espai"), 160)
        start = feed.iso_day(str(r.get("data_inici", ""))[:10])
        end = feed.iso_day(str(r.get("data_fi", ""))[:10])
        code = str(r.get("codi", ""))
        if (not title or not venue or not start or not end or not code.isdigit() or end < today
                or end < start or (end - start).days > MAX_SPAN_DAYS or SKIP_VENUES.search(venue)):
            continue
        url = f"https://agenda.cultura.gencat.cat/ca/activitat.html/{code}"
        key = (feed.fuzzy_token(title), feed.fuzzy_token(venue))
        if key in seen or code in seen:
            continue  # the dataset repeats an exhibition once per room, venue or date block
        seen.update((key, code))
        out.append({"id": stable_id(url, start.isoformat(), end.isoformat()), "title": title, "venue": venue,
                    "start": start.isoformat(), "end": end.isoformat(), "url": url, "source_id": SOURCE_ID})
    return sorted(out, key=lambda e: (e["end"], e["title"]))[:MAX_ITEMS]


def validate(doc, *, today=None):
    if not isinstance(doc, dict) or set(doc) != FILE_KEYS or doc["schema_version"] != VERSION:
        raise ValueError("unknown exhibitions format")
    checked = feed.iso_stamp(doc["checked_at"])
    if not checked or doc["timezone"] != "Europe/Madrid" or doc["status"] not in {"current", "last_known"}:
        raise ValueError("invalid exhibitions header")
    items = doc["exhibitions"]
    if not isinstance(items, list) or len(items) > MAX_ITEMS:
        raise ValueError("exhibitions exceed bounds")
    today = today or checked.astimezone(feed.MADRID).date()
    seen = set()
    for e in items:
        if not isinstance(e, dict) or set(e) != KEYS or e["source_id"] != SOURCE_ID:
            raise ValueError("invalid exhibition fields")
        start, end = feed.iso_day(e["start"]), feed.iso_day(e["end"])
        u = feed.normal_url(e["url"])
        if (not start or not end or end < start or e["title"] != feed.text(e["title"], 200) or not e["title"]
                or e["venue"] != feed.text(e["venue"], 160) or not u or u.hostname != "agenda.cultura.gencat.cat"
                or not URL_RE.fullmatch(u.path) or e["id"] != stable_id(e["url"], e["start"], e["end"])
                or e["id"] in seen):
            raise ValueError("invalid, stale or untrusted exhibition values")
        seen.add(e["id"])
    return doc


def previous_remote():
    try:
        return validate(json.loads(feed.previous_response(REMOTE, 2 * feed.MAX_BYTES)))
    except (OSError, ValueError):
        return None


def build(now, fetch, previous):
    """A fresh list, or yesterday's (marked last_known) while the source is down."""
    today = now.astimezone(feed.MADRID).date()
    try:
        items = rows_to_exhibitions(fetch(query(today)), today)
        if not items:
            raise ValueError("source returned no exhibitions")
        status, stamp = "current", now
    except (OSError, ValueError) as err:
        print(f"Exhibitions source unavailable: {err}", file=sys.stderr)
        stamp = feed.iso_stamp(previous["checked_at"]) if previous else None
        if not previous or now - stamp > timedelta(days=MAX_STALE_DAYS):
            items, status, stamp = [], "last_known", now
        else:
            items = [e for e in previous["exhibitions"] if e["end"] >= today.isoformat()]
            status = "last_known"
    return validate({"schema_version": VERSION, "checked_at": stamp.astimezone(timezone.utc).isoformat(),
                     "timezone": "Europe/Madrid", "status": status, "exhibitions": items}, today=today)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path)
    cli.add_argument("--validate", type=Path)
    args = cli.parse_args()
    if args.validate:
        doc = validate(json.loads(args.validate.read_bytes()))
        print(f"Valid exhibitions file: {len(doc['exhibitions'])} exhibitions, {doc['status']}")
        return
    if not args.output:
        cli.error("--output required")
    doc = build(datetime.now(timezone.utc), lambda url: feed.fetch_document(url, json_data=True), previous_remote())
    args.output.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Prepared {len(doc['exhibitions'])} exhibitions ({doc['status']}).")


if __name__ == "__main__":
    main()
