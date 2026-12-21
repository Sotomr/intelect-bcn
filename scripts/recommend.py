"""Recommendations for the reader: the "Per a tu" landing page.

Scores every upcoming event from the organiser feed and the editorial file
against the reader's taste in data/profile.json ("taste": topic, format and
organiser weights) and writes recommendations.json to the data branch. The web
shows it as its first page; the file carries everything the page needs, so it
works even if an event's id changes between feeds.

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

try:
    from . import refresh_public_feed as feed
    from .source_registry import PROFILE, fold
except ImportError:
    import refresh_public_feed as feed
    from source_registry import PROFILE, fold

VERSION = 1
EDITORIAL = "https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-editorial/editorial-events.json"
WINDOW_DAYS = 45
SOON_DAYS = 7
MAX_PICKS = 40
FILE_KEYS = {"schema_version", "generated_at", "timezone", "window", "picks"}
PICK_KEYS = {"id", "title", "organizer", "date", "time", "venue", "url", "summary", "score", "reasons", "sessions", "highlight"}
TIME = re.compile(r"(?:[01]\d|2[0-3]):[0-5]\d")
# Numbered parts of one course or series: "…: Session 2", "… (1/2)", "… Part II".
SERIES_TAIL = re.compile(r"[\s:,(\-–]*(?:session|sessio|sesion|part|parte|\d+\s*/\s*\d+)\b.*$", re.I)


def load_taste(path=PROFILE):
    data = json.loads(Path(path).read_text(encoding="utf-8")).get("taste")
    if not isinstance(data, dict):
        raise ValueError("profile has no taste section")

    def rules(group):
        return [(key, int(r["weight"]), re.compile(r["pattern"]), {"ca": r.get("ca", ""), "en": r.get("en", "")})
                for key, r in (data.get(group) or {}).items()]

    orgs = [(fold(name), int(r["weight"]), {"ca": r.get("ca", ""), "en": r.get("en", "")})
            for name, r in (data.get("organizers") or {}).items()]
    return {"topics": rules("topics"), "formats": rules("formats"), "organizers": orgs,
            "min_score": data.get("min_score", 5), "max_picks": min(data.get("max_picks", 15), MAX_PICKS),
            "highlights": data.get("highlights", 3), "max_per_organizer": data.get("max_per_organizer", 3),
            "max_per_topic": data.get("max_per_topic") or {}}


def score(event, taste, today):
    """(score, reasons) for one normalised event."""
    text = fold(" ".join([event["title"], event["organizer"], event.get("topic", ""), event.get("summary", "")]))
    reasons, total = [], 0.0
    hits = sorted(((w, label, key) for key, w, rx, label in taste["topics"] if rx.search(text)), key=lambda h: -h[0])
    # A capped topic (e.g. cinema) wins, so the cap counts every event it touches.
    capped = [h[2] for h in hits if h[2] in taste["max_per_topic"]]
    event["_topic"] = capped[0] if capped else hits[0][2] if hits else ""
    if hits:
        # The best topic counts in full; each extra one adds a little.
        total += hits[0][0] + 0.5 * sum(h[0] for h in hits[1:3])
        reasons += [h[1] for h in hits[:2]]
    for _, w, rx, label in taste["formats"]:
        if rx.search(text):
            total += w
            if w > 0 and label["ca"]:
                reasons.append(label)
    org = fold(event["organizer"] + " " + event.get("venue", ""))
    for name, w, label in taste["organizers"]:
        if name and name in org:
            total += w
            if w > 0 and label["ca"] and label not in reasons:
                reasons.append(label)
            break
    if not event["time"]:
        total -= 1  # can't plan around it yet
    days = (date.fromisoformat(event["date"]) - today).days
    if days <= SOON_DAYS:
        total += 0.5
    return round(total, 2), reasons[:3]


def normalise(public, editorial, today):
    """Both feeds as one list, the same occurrence kept once (organiser feed first)."""
    out, seen = [], set()
    last = (today + timedelta(days=WINDOW_DAYS)).isoformat()

    def add(e):
        key = (e["date"], e["time"], feed.fuzzy_token(e["title"]))
        url_key = (e["date"], e["url"].split("#")[0].rstrip("/"))
        if key in seen or url_key in seen or not (today.isoformat() <= e["date"] <= last):
            return
        seen.update((key, url_key))
        out.append(e)

    for e in (public or {}).get("events", []):
        if e.get("source_status") not in {"current", "last_known"}:
            continue
        add({"title": e["title"], "organizer": e["organizer"], "date": e["date"],
             "time": e["time"] if e.get("time_kind") != "doors" and TIME.fullmatch(e.get("time") or "") else (e.get("time") or ""),
             "venue": e.get("venue") or "", "url": e.get("registration_url") or e["url"]})
    for e in (editorial or {}).get("events", []):
        v = e.get("venue") if isinstance(e.get("venue"), dict) else {}
        add({"title": feed.text(e.get("title"), 200), "organizer": feed.text(e.get("organizer"), 140),
             "date": e.get("date", ""), "time": e.get("time") or "", "venue": feed.text(v.get("name"), 160),
             "url": e.get("url", ""), "topic": e.get("topic") or "", "summary": feed.text(e.get("summary"), 300)})
    return [e for e in out if e["title"] and e["organizer"] and feed.iso_day(e["date"]) and feed.normal_url(e["url"])]


def pick(events, taste, today):
    scored = []
    for e in events:
        s, reasons = score(e, taste, today)
        if s >= taste["min_score"]:
            scored.append((s, e, reasons))
    # A course with five sessions is one recommendation, shown on its first date.
    series, picks = {}, []
    for s, e, reasons in sorted(scored, key=lambda x: (x[1]["date"], x[1]["time"])):
        head = e["title"].split(":")[0] if len(e["title"].split(":")[0]) >= 12 else e["title"]
        key = (fold(e["organizer"]), fold(SERIES_TAIL.sub("", head)).strip())
        if key in series:
            series[key]["sessions"] += 1
            continue
        item = {"title": e["title"], "organizer": e["organizer"], "date": e["date"], "time": e["time"],
                "_topic": e.get("_topic", ""), "venue": e["venue"], "url": e["url"], "summary": e.get("summary", ""), "score": s, "reasons": reasons, "sessions": 1, "highlight": False}
        series[key] = item
        picks.append(item)
    per_org, per_topic, chosen = {}, {}, []
    for item in sorted(picks, key=lambda x: (-x["score"], x["date"], x["time"])):
        org, topic = fold(item["organizer"]), item.pop("_topic")
        if (per_org.get(org, 0) >= taste["max_per_organizer"]
                or per_topic.get(topic, 0) >= taste["max_per_topic"].get(topic, MAX_PICKS)):
            continue
        per_org[org] = per_org.get(org, 0) + 1
        per_topic[topic] = per_topic.get(topic, 0) + 1
        chosen.append(item)
        if len(chosen) == taste["max_picks"]:
            break
    # Highlights: the best of the next week, or of the next fortnight when the week is thin.
    for days in (SOON_DAYS, 2 * SOON_DAYS):
        limit = (today + timedelta(days=days)).isoformat()
        best = [x for x in chosen if x["date"] <= limit][:taste["highlights"]]
        if len(best) == taste["highlights"]:
            break
    for item in best:
        item["highlight"] = True
    for item in chosen:
        item["id"] = hashlib.sha256(f"{item['url']}\x1f{item['date']}\x1f{item['time']}".encode()).hexdigest()[:20]
    return sorted(chosen, key=lambda x: (not x["highlight"], x["date"], x["time"]))


def validate(doc):
    if not isinstance(doc, dict) or set(doc) != FILE_KEYS or doc["schema_version"] != VERSION:
        raise ValueError("unknown recommendations format")
    stamp = feed.iso_stamp(doc["generated_at"])
    w = doc["window"]
    if (not stamp or doc["timezone"] != "Europe/Madrid" or not isinstance(w, dict) or set(w) != {"start", "end"}
            or not feed.iso_day(w["start"]) or not feed.iso_day(w["end"])):
        raise ValueError("invalid recommendations header")
    picks = doc["picks"]
    if not isinstance(picks, list) or len(picks) > MAX_PICKS:
        raise ValueError("recommendations exceed bounds")
    ids = set()
    for p in picks:
        if not isinstance(p, dict) or set(p) != PICK_KEYS:
            raise ValueError("invalid recommendation fields")
        u = feed.normal_url(p["url"])
        if (not p["title"] or p["title"] != feed.text(p["title"], 200) or p["organizer"] != feed.text(p["organizer"], 140)
                or p["venue"] != feed.text(p["venue"], 170) or p["summary"] != feed.text(p["summary"], 300) or not feed.iso_day(p["date"]) or not u
                or not (w["start"] <= p["date"] <= w["end"]) or (p["time"] and not TIME.fullmatch(p["time"]))
                or not isinstance(p["score"], (int, float)) or not isinstance(p["sessions"], int) or p["sessions"] < 1
                or not isinstance(p["highlight"], bool) or p["id"] in ids
                or not re.fullmatch(r"[0-9a-f]{20}", str(p["id"]))
                or not isinstance(p["reasons"], list) or len(p["reasons"]) > 3
                or any(not isinstance(r, dict) or set(r) != {"ca", "en"}
                       or not all(isinstance(v, str) and 0 < len(v) <= 40 for v in r.values()) for r in p["reasons"])):
            raise ValueError("invalid recommendation values")
        ids.add(p["id"])
    return doc


def build(now, public, editorial, taste):
    today = now.astimezone(feed.MADRID).date()
    picks = pick(normalise(public, editorial, today), taste, today)
    return validate({"schema_version": VERSION, "generated_at": now.astimezone(timezone.utc).isoformat(),
                     "timezone": "Europe/Madrid",
                     "window": {"start": today.isoformat(), "end": (today + timedelta(days=WINDOW_DAYS)).isoformat()},
                     "picks": picks})


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--events", type=Path, help="current-events.json just collected")
    cli.add_argument("--editorial", type=Path, help="editorial-events.json (default: the published one)")
    cli.add_argument("--output", type=Path)
    cli.add_argument("--validate", type=Path)
    args = cli.parse_args()
    if args.validate:
        doc = validate(json.loads(args.validate.read_bytes()))
        print(f"Valid recommendations: {len(doc['picks'])} picks")
        return
    if not args.events or not args.output:
        cli.error("--events and --output required")
    public = json.loads(args.events.read_bytes())
    try:
        editorial = json.loads(args.editorial.read_bytes() if args.editorial
                               else feed.previous_response(EDITORIAL, feed.MAX_BYTES))
    except (OSError, ValueError) as err:
        print(f"Editorial file unavailable, recommending from the organiser feed only: {err}", file=sys.stderr)
        editorial = None
    doc = build(datetime.now(timezone.utc), public, editorial, load_taste())
    args.output.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Prepared {len(doc['picks'])} recommendations.")
    for p in doc["picks"]:
        print(f"  {p['score']:>5} {'★' if p['highlight'] else ' '} {p['date']} {p['time'] or '--:--'} "
              f"{p['organizer'][:28]:28} {p['title'][:70]}" + (f" (+{p['sessions'] - 1})" if p["sessions"] > 1 else ""))


if __name__ == "__main__":
    main()
