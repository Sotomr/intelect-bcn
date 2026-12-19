"""Leads for the editorial agent: what robots can't turn into events by themselves.

Some of the best talks are only announced in a newsletter, a Telegram channel or
a message from a friend. This script gathers those announcements, unverified,
into leads.json on the data branch. The editorial research agent reads it on
every run, opens each promising link on the organiser's own site and only then
adds an event (docs/EDITORIAL_AGENT.md, step 3).

Inputs:
- data/leads_sources.json: public newsletter archives with a feed (Mailchimp,
  Substack, blog RSS/Atom) and public Telegram channels (t.me/s/<name>).
- Links the reader sends to the Telegram bot (only from TELEGRAM_CHAT_ID).

Fetching uses the stdlib plus BeautifulSoup; validation is stdlib only.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

try:
    from . import refresh_public_feed as feed
except ImportError:
    import refresh_public_feed as feed

VERSION = 1
SOURCES = Path(__file__).resolve().parents[1] / "data/leads_sources.json"
REMOTE = "https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/leads.json"
KEEP_DAYS = 21            # announcements older than this are no longer leads
SUBMISSION_DAYS = 30      # what the reader sends stays until the agent has had several runs
MAX_PER_SOURCE = 15
MAX_LEADS = 400
MAX_BYTES = 3_000_000
UA = "IntelectBCN-Radar/1.0 (+https://sotomr.github.io/intelect-bcn/)"
KINDS = {"rss", "telegram", "submission"}
FILE_KEYS = {"schema_version", "generated_at", "sources", "leads"}
LEAD_KEYS = {"id", "kind", "source_id", "organizer", "title", "url", "published", "text"}
URL_IN_TEXT = re.compile(r"https://[^\s<>\"')\]]+")


def lead_id(kind, url, text):
    return hashlib.sha256(f"{kind}\x1f{url}\x1f{text[:200]}".encode()).hexdigest()[:20]


def clean(value, limit):
    """Plain single-line text the validator accepts (no markup, no control chars)."""
    value = re.sub(r"<[^>]*>", " ", value or "")
    value = re.sub(r"[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]", " ", value)
    return feed.text(re.sub(r"\s+", " ", value).strip()[:limit].strip(), limit)


def get(url, max_bytes=MAX_BYTES):
    if not feed.robots_allowed_safe(url):
        raise OSError(f"robots.txt disallows {url}")
    with urlopen(Request(url, headers={"User-Agent": UA}), timeout=20) as res:
        return res.read(max_bytes + 1)[:max_bytes]


def _when(value):
    for parse in (lambda v: datetime.fromisoformat(v.replace("Z", "+00:00")), parsedate_to_datetime):
        try:
            d = parse(value.strip())
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except (TypeError, ValueError, AttributeError, IndexError):
            continue
    return None


def rss_items(raw, base_url):
    """(title, link, published datetime|None, text) from RSS 2.0 or Atom."""
    from bs4 import BeautifulSoup
    root = ET.fromstring(raw)
    out = []
    for item in root.iter():
        tag = item.tag.split("}")[-1]
        if tag not in {"item", "entry"}:
            continue
        def child(*names):
            # Element truthiness counts sub-elements, so compare with None explicitly.
            for name in names:
                for c in item:
                    if c.tag.split("}")[-1] == name:
                        return c
            return None
        title_el = child("title")
        title = (title_el.text if title_el is not None else "") or ""
        link_el = child("link")
        link = ""
        if link_el is not None:
            link = link_el.get("href") or (link_el.text or "")
        date_el = child("pubDate", "published", "updated", "date")
        body_el = child("encoded", "description", "summary", "content")
        body = BeautifulSoup(body_el.text or "", "html.parser").get_text(" ") if body_el is not None else ""
        out.append((title, link.strip() or base_url, _when(date_el.text) if date_el is not None and date_el.text else None, body))
    return out


def telegram_items(raw, channel_url):
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(raw, "html.parser")
    out = []
    for msg in soup.select("div.tgme_widget_message[data-post]"):
        body = msg.select_one(".tgme_widget_message_text")
        stamp = msg.select_one("time[datetime]")
        if not body:
            continue
        text = body.get_text(" ")
        links = [a.get("href") for a in body.select("a[href^='https://']")]
        post = "https://t.me/" + msg["data-post"]
        out.append((text.split("\n")[0][:120], links[0] if links else post,
                    _when(stamp["datetime"]) if stamp else None, text + (" " + " ".join(links) if links else "")))
    return out


def from_source(src, now):
    raw = get(src["url"])
    items = telegram_items(raw, src["url"]) if src["kind"] == "telegram" else rss_items(raw, src.get("page") or src["url"])
    cutoff = now - timedelta(days=KEEP_DAYS)
    leads = []
    for title, link, published, body in items:
        if published and published < cutoff:
            continue
        url = link if feed.normal_url(link, keep_query=True, max_len=600) else src.get("page") or src["url"]
        text = clean(body, 1200)
        leads.append({"id": lead_id(src["kind"], url, text), "kind": src["kind"], "source_id": src["id"],
                      "organizer": clean(src["organizer"], 140), "title": clean(title, 200) or clean(src["organizer"], 140),
                      "url": url, "published": (published or now).astimezone(timezone.utc).isoformat(), "text": text})
    return sorted(leads, key=lambda x: x["published"], reverse=True)[:MAX_PER_SOURCE]


def submissions(now, token, chat_id):
    """Links the reader sent to the bot. Updates aren't confirmed, so Telegram keeps
    them for 24 h and every run in that window sees them; older ones live on in the
    previous leads.json."""
    raw = get_api(f"https://api.telegram.org/bot{token}/getUpdates?allowed_updates=%5B%22message%22%5D")
    data = json.loads(raw)
    out = []
    for upd in data.get("result", []) if data.get("ok") else []:
        msg = upd.get("message") or {}
        if str((msg.get("chat") or {}).get("id")) != str(chat_id):
            continue  # only the reader's own chat can suggest events
        text = msg.get("text") or msg.get("caption") or ""
        when = datetime.fromtimestamp(msg.get("date", now.timestamp()), timezone.utc)
        for url in URL_IN_TEXT.findall(text)[:3]:
            if not feed.normal_url(url, keep_query=True, max_len=600):
                continue
            note = clean(text, 1200)
            out.append({"id": lead_id("submission", url, ""), "kind": "submission", "source_id": "telegram-bot",
                        "organizer": "Suggeriment del lector", "title": clean(URL_IN_TEXT.sub("", text), 200) or url[:200],
                        "url": url, "published": when.isoformat(), "text": note})
    return out


def get_api(url):
    # The Bot API is not a crawled site: no robots.txt, and the token never leaves this call.
    with urlopen(Request(url, headers={"User-Agent": UA}), timeout=20) as res:
        return res.read(MAX_BYTES)


def load_sources(path=SOURCES):
    rows = json.loads(Path(path).read_text(encoding="utf-8"))
    ids = set()
    for r in rows:
        if (not isinstance(r, dict) or r.get("kind") not in {"rss", "telegram"} or not r.get("id") or r["id"] in ids
                or not r.get("organizer") or not feed.normal_url(r.get("url", ""), keep_query=True, max_len=600)):
            raise ValueError(f"invalid lead source: {r!r}")
        if r["kind"] == "telegram" and not re.fullmatch(r"https://t\.me/s/[A-Za-z0-9_]{4,64}", r["url"]):
            raise ValueError(f"telegram sources must be public t.me/s/ pages: {r['id']}")
        ids.add(r["id"])
    return rows


def validate(doc):
    if not isinstance(doc, dict) or set(doc) != FILE_KEYS or doc["schema_version"] != VERSION:
        raise ValueError("unknown leads format")
    if not feed.iso_stamp(doc["generated_at"]) or not isinstance(doc["sources"], dict):
        raise ValueError("invalid leads header")
    if any(not isinstance(k, str) or v not in {"ok", "failed"} for k, v in doc["sources"].items()):
        raise ValueError("invalid lead source status")
    leads = doc["leads"]
    if not isinstance(leads, list) or len(leads) > MAX_LEADS:
        raise ValueError("leads exceed bounds")
    ids = set()
    for x in leads:
        if (not isinstance(x, dict) or set(x) != LEAD_KEYS or x["kind"] not in KINDS or x["id"] in ids
                or not re.fullmatch(r"[0-9a-f]{20}", str(x["id"])) or not feed.iso_stamp(x["published"])
                or not feed.normal_url(x["url"], keep_query=True, max_len=600)
                or any(not isinstance(x[k], str) or x[k] != clean(x[k], n)
                       for k, n in (("organizer", 140), ("title", 200), ("text", 1200), ("source_id", 80)))):
            raise ValueError("invalid lead values")
        ids.add(x["id"])
    return doc


def previous_remote():
    try:
        return validate(json.loads(feed.previous_response(REMOTE, MAX_BYTES)))
    except (OSError, ValueError):
        return None


def build(now, sources, fetch_source, previous, submitted=()):
    leads, status = [], {}
    for src in sources:
        try:
            leads += fetch_source(src, now)
            status[src["id"]] = "ok"
        except Exception as err:  # one broken feed must not cost the others
            print(f"Lead source {src['id']} failed: {err}", file=sys.stderr)
            status[src["id"]] = "failed"
            # Keep what that source said last time while it's down.
            leads += [x for x in (previous or {}).get("leads", []) if x["source_id"] == src["id"]]
    keep_after = (now - timedelta(days=SUBMISSION_DAYS)).isoformat()
    old_submissions = [x for x in (previous or {}).get("leads", []) if x["kind"] == "submission" and x["published"] >= keep_after]
    seen, out = set(), []
    for x in list(submitted) + old_submissions + leads:
        if x["id"] in seen:
            continue
        seen.add(x["id"])
        out.append(x)
    subs = [x for x in out if x["kind"] == "submission"]
    rest = sorted((x for x in out if x["kind"] != "submission"), key=lambda x: x["published"], reverse=True)
    return validate({"schema_version": VERSION, "generated_at": now.astimezone(timezone.utc).isoformat(),
                     "sources": status, "leads": (subs + rest)[:MAX_LEADS]})


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path)
    cli.add_argument("--validate", type=Path)
    args = cli.parse_args()
    if args.validate:
        doc = validate(json.loads(args.validate.read_bytes()))
        print(f"Valid leads file: {len(doc['leads'])} leads")
        return
    if not args.output:
        cli.error("--output required")
    now = datetime.now(timezone.utc)
    submitted = []
    token, chat = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("TELEGRAM_CHAT_ID")
    if token and chat:
        try:
            submitted = submissions(now, token, chat)
        except (OSError, ValueError) as err:
            print(f"Bot suggestions unavailable: {type(err).__name__}", file=sys.stderr)  # never echo the token
    doc = build(now, load_sources(), from_source, previous_remote(), submitted)
    args.output.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    ok = sum(v == "ok" for v in doc["sources"].values())
    print(f"Prepared {len(doc['leads'])} leads from {ok}/{len(doc['sources'])} sources, "
          f"{sum(x['kind'] == 'submission' for x in doc['leads'])} suggested by the reader.")


if __name__ == "__main__":
    main()
