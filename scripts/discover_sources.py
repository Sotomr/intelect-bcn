"""Find new organiser agendas outside data/sources.json and add them by themselves.

Seeds (no search engine needed; everything is already public on the data branches):
  * discovery-sources.json on intelect-editorial: organisers the research agent found
    with its open web searches,
  * editorial-events.json on intelect-editorial: organisers of events it published,
  * leads.json on intelect-feed: newsletter and reader links.

For every seed whose site the robot does not cover yet, it looks for a feed a
generic adapter can read (Luma calendar, iCalendar link, WordPress Events Calendar
API, schema.org Event JSON-LD on the page or on its detail pages), builds a
registry row and runs it. A candidate that returns upcoming, timed events that
match the reader's profile on three different days is promoted: its row goes into
discovery.json "sources", which the publisher joins with --discovered. A promoted
source that keeps failing or empties is demoted, and the agenda retried a month later.
Sites with no readable feed are listed as "no_feed" for the research agent.

Network access goes through the publisher's fetch_document: https only, robots.txt
(most specific rule), size bound, challenge pages refused, an allowlist per candidate.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
import sys
import threading
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import Request, build_opener

try:
    from . import refresh_public_feed as feed
    from . import source_registry as registry
except ImportError:
    import refresh_public_feed as feed
    import source_registry as registry

VERSION = 1
RAW = "https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/"
REMOTE = RAW + "intelect-feed/discovery.json"
SEEDS = {
    "agent": RAW + "intelect-editorial/discovery-sources.json",
    "editorial": RAW + "intelect-editorial/editorial-events.json",
    "lead": RAW + "intelect-feed/leads.json",
}
HEALTH = RAW + "intelect-feed/source-health.json"

PROMOTE_AFTER_DAYS = 3        # distinct days with relevant, timed events
DROP_AFTER_FAILED_PROBES = 3  # failed daily probes before a candidate is parked
DEMOTE_AFTER_FAILURES = 6     # failed collector runs (4 a day) before a promoted source goes
DEMOTE_AFTER_EMPTY_DAYS = 21  # promoted source with no events for three weeks
RETRY_DAYS = 30
MAX_PROMOTED = 40
MAX_CANDIDATES = 400
MAX_PROBES = 24               # per run; the rest wait for the next run (4 a day)
MAX_DETAILS = 12
WORKERS = 6
DEADLINE_SECONDS = 240
WINDOW_DAYS = 120

STATES = {"probing", "promoted", "no_feed", "irrelevant", "blocked", "covered", "dropped"}
CANDIDATE_KEYS = {"key", "organizer", "seed_url", "origins", "state", "first_seen", "last_probe",
                  "ok_days", "failures", "events", "relevant", "note", "retry_after", "row"}
# Platforms without public machine-readable calendars, or that the reader does not want.
SKIP_HOST = re.compile(
    r"(?:^|\.)(?:meetup\.com|eventbrite\.[a-z.]+|facebook\.com|instagram\.com|x\.com|twitter\.com|t\.me|"
    r"telegram\.me|youtube\.com|youtu\.be|linkedin\.com|google\.[a-z.]+|forms\.gle|goo\.gl|bit\.ly|"
    r"linktr\.ee|wikipedia\.org|github\.com|substack\.com|medium\.com|tiktok\.com|whatsapp\.com|"
    r"raw\.githubusercontent\.com|githubusercontent\.com|apple\.com|spotify\.com)\Z")
# One host, many organisers: the seed path, not the host, names the candidate.
SHARED_HOST = {"ajuntament.barcelona.cat", "luma.com", "lu.ma", "www.barcelona.cat", "barcelona.cat"}
LUMA_CAL = re.compile(r"\bcal-[A-Za-z0-9]{10,20}\b")
AGENDA_WORD = re.compile(
    r"agenda|calendar|calendari|events?\b|eventos?|activitats?|actividades?|programa|activities|"
    r"seminar|seminaris?|seminarios?|conferenc|xerrad|charlas?|talks?|lectures?|colloqui|actes\b", re.I)
BARCELONA = re.compile(r"barcelona|\bbcn\b|\b080[0-4]\d\b|hospitalet|badalona|sant adria|bellaterra", re.I)

_local = threading.local()


# ── small helpers ───────────────────────────────────────────────────────────


def now_utc():
    return datetime.now(timezone.utc)


def label(value, limit=80):
    """Display-safe organiser name (the feed validator refuses control characters and <>)."""
    value = re.sub(r"[<>\x00-\x1f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]", "", str(value or ""))
    value = " ".join(value.split())
    return value[:limit].rstrip(" -·|,") if value else ""


def seed_url(value):
    u = feed.normal_url(value, keep_query=True, max_len=400)
    if not u or SKIP_HOST.search(u.hostname or ""):
        return None
    return u


def candidate_key(u):
    host = u.hostname.removeprefix("www.")
    if u.hostname in SHARED_HOST:
        parts = [p for p in u.path.split("/") if p][:1 if "luma" in host or "lu.ma" in host else 2]
        return "/".join([host] + parts).lower()
    return host


def make_id(key, taken):
    base = "auto-" + re.sub(r"[^a-z0-9]+", "-", key.lower()).strip("-")
    base = base[:38].rstrip("-")
    sid, n = base, 2
    while sid in taken:
        sid = f"{base[:35].rstrip('-')}-{n}"
        n += 1
    return sid


def covered_hosts():
    """Hosts the robot already reads (non-shared hosts only count as covered)."""
    out = set()
    for row in feed.POLICY.values():
        out.update({row[1], row[3]})
    return {h.removeprefix("www.") for h in out if h not in SHARED_HOST}


def covered(key, u):
    """On a shared host, a source covers the candidate when its paths start with the key's."""
    host = u.hostname.removeprefix("www.")
    if u.hostname not in SHARED_HOST:
        return host in covered_hosts()
    prefix = re.escape("/" + key.split("/", 1)[1]) if "/" in key else ""
    return bool(prefix) and any(
        row[h].removeprefix("www.") == host and row[p].startswith(prefix)
        for row in feed.POLICY.values() for h, p in ((1, 2), (3, 4)))


def remote_json(url, max_bytes=4_000_000):
    try:
        return json.loads(feed.previous_response(url, max_bytes)[:max_bytes])
    except HTTPError as err:
        if err.code == 404:
            return None
        raise


# ── seeds ───────────────────────────────────────────────────────────────────


def seeds_from(agent, editorial, leads):
    """[(origin, organizer, url)] from the three public files; malformed rows are skipped."""
    out = []
    for row in (agent or {}).get("sources") or []:
        if isinstance(row, dict) and row.get("state") not in {"unavailable"}:
            out.append(("agent", row.get("organizer"), row.get("url")))
    for e in (editorial or {}).get("events") or []:
        if isinstance(e, dict):
            out.append(("editorial", e.get("organizer"), e.get("url")))
    for x in (leads or {}).get("leads") or []:
        if isinstance(x, dict) and x.get("kind") in {"rss", "submission"}:
            out.append(("lead", x.get("organizer") if x.get("kind") == "rss" else "", x.get("url")))
    return out


def merge_seeds(candidates, seeds, today):
    for origin, organizer, url in seeds:
        u = seed_url(url)
        if not u:
            continue
        key = candidate_key(u)
        if key in candidates:
            c = candidates[key]
            if origin not in c["origins"]:
                c["origins"] = sorted(set(c["origins"]) | {origin})
            if not c["organizer"] and label(organizer):
                c["organizer"] = label(organizer)
            # An agenda page named by the agent beats an event page or a news post.
            if origin == "agent" and "agent" not in c.get("_seeded", ()) and c["state"] != "promoted":
                c["seed_url"] = urlunsplit(u._replace(fragment=""))
            continue
        if len(candidates) >= MAX_CANDIDATES:
            continue
        state = "covered" if covered(key, u) else "probing"
        candidates[key] = {
            "key": key, "organizer": label(organizer), "seed_url": urlunsplit(u._replace(fragment="")),
            "origins": [origin], "state": state, "first_seen": today.isoformat(), "last_probe": "",
            "ok_days": [], "failures": 0, "events": 0, "relevant": 0, "note": "", "retry_after": "",
            "row": None,
        }
    return candidates


# ── fetching ────────────────────────────────────────────────────────────────


def probe_read(url, **kw):
    """The publisher's fetcher with this thread's candidate allowlist."""
    return feed.fetch_document(url, allow=_local.allow, **kw)


def final_url(url, hops=3):
    """Follow up to three https redirects that stay on the same site (www or not)."""
    site = urlsplit(url).hostname.removeprefix("www.")
    opener = build_opener(feed.NoRedirect())
    for _ in range(hops + 1):
        if not feed.robots_allowed(url):
            raise PermissionError("robots policy prohibits this page")
        try:
            req = Request(url, method="HEAD", headers={"User-Agent": "IntelectBCN-Radar/1.0"})
            with opener.open(req, timeout=12):
                return url
        except HTTPError as err:
            if err.code in (301, 302, 303, 307, 308) and err.headers.get("Location"):
                nxt = feed.normal_url(urljoin(url, err.headers["Location"]), keep_query=True)
                if not nxt or nxt.hostname.removeprefix("www.") != site:
                    raise ValueError("redirects off the organiser's site")
                url = urlunsplit(nxt)
                continue
            if err.code in (400, 403, 405, 501):
                return url  # some servers refuse HEAD; GET decides
            raise
    raise ValueError("too many redirects")


def read_page(url):
    u = urlsplit(url)
    _local.allow.append((u.hostname, re.escape(u.path or "/")))
    return feed.fetch_document(url, allow=_local.allow)


# ── feed detection ──────────────────────────────────────────────────────────


def path_regex(paths):
    """Narrowest simple regex covering every event path: common prefix + 1..3 segments."""
    split = [[p for p in path.split("/") if p] for path in paths]
    split = [s for s in split if s]
    if not split:
        return None
    common = []
    for parts in zip(*split):
        if len(set(parts)) != 1:
            break
        common.append(parts[0])
    if any(len(s) == len(common) for s in split):
        common = common[:-1]  # one event lives on the prefix itself
    extra = max(len(s) - len(common) for s in split)
    if extra > 3 or (not common and extra > 2):
        return None
    head = "/" + "".join(re.escape(c) + "/" for c in common)
    tail = "[^/]+" if extra == 1 else f"(?:[^/]+/){{0,{extra - 1}}}[^/]+"
    return head + tail + "/?"


def luma_row(page, url):
    ids = LUMA_CAL.findall(str(page))
    if not ids:
        return None
    cal = max(set(ids), key=ids.count)
    return {"adapter": "ics", "url": f"https://api.lu.ma/ics/get?entity=calendar&id={cal}",
            "event_host": "luma.com", "event_path": "/[A-Za-z0-9-]{6,60}/?"}


LUMA_LINK = re.compile(r"https://(?:www\.)?(?:luma\.com|lu\.ma)/[A-Za-z0-9][A-Za-z0-9._-]{2,60}")


def luma_linked_row(page, url):
    """A site that lists its events on Luma: an event page names the calendar."""
    links = []
    for a in page.select("a[href]"):
        found = LUMA_LINK.match(a.get("href") or "")
        if found and found.group(0) not in links and not re.search(r"/(?:discover|signin|create|home|user)\b", found.group(0)):
            links.append(found.group(0).replace("lu.ma/", "luma.com/").replace("www.", ""))
    for link in links[:2]:
        try:
            other = read_page(link)
        except (OSError, ValueError):
            continue
        ids = LUMA_CAL.findall(str(other))
        if ids:
            cal = max(set(ids), key=ids.count)
            return {"adapter": "ics", "url": f"https://api.lu.ma/ics/get?entity=calendar&id={cal}",
                    "event_host": "luma.com", "event_path": "/[A-Za-z0-9-]{6,60}/?"}
    return None


def ics_row(page, url):
    host = urlsplit(url).hostname
    links = [x.get("href") for x in page.select('link[type="text/calendar"], a[href]')]
    for href in links:
        if not href:
            continue
        href = "https://" + href[len("webcal://"):] if href.lower().startswith("webcal://") else href
        if not re.search(r"\.ics(?:$|\?)|[?&](?:ical|ics)=1|/ical/?$|/feed/ical", href, re.I):
            continue
        u = feed.normal_url(urljoin(url, href), keep_query=True)
        if u and u.hostname.removeprefix("www.") == host.removeprefix("www."):
            return {"adapter": "ics", "url": urlunsplit(u), "event_host": host, "event_path": ".*",
                    "fallback_url": urlunsplit(urlsplit(url)._replace(query="", fragment=""))}
    return None


def tribe_row(page, url):
    if "wp-content" not in str(page)[:400_000]:
        return None
    host = urlsplit(url).hostname
    api = f"https://{host}/wp-json/tribe/events/v1/events"
    _local.allow.append((host, re.escape("/wp-json/tribe/events/v1/events")))
    try:
        data = feed.fetch_document(api + "?per_page=5", json_data=True, allow=_local.allow)
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or not isinstance(data.get("events"), list):
        return None
    return {"adapter": "tribe_api", "url": api, "event_host": host, "event_path": ".*"}


def jsonld_row(page, url):
    try:
        from . import independent_radar as radar
    except ImportError:
        import independent_radar as radar
    if not radar.ld_events(page, url, "probe"):
        return None
    u = urlsplit(url)
    return {"adapter": "jsonld", "url": urlunsplit(u._replace(fragment="")), "event_host": u.hostname,
            "event_path": ".*", "fallback_url": urlunsplit(u._replace(query="", fragment=""))}


def detail_row(page, url):
    """Listing page whose links lead to pages carrying Event JSON-LD."""
    try:
        from . import independent_radar as radar
    except ImportError:
        import independent_radar as radar
    u = urlsplit(url)
    links = []
    for a in page.select("a[href]"):
        v = feed.normal_url(urljoin(url, a.get("href") or ""))
        if (v and v.hostname == u.hostname and v.path.rstrip("/") != u.path.rstrip("/")
                and AGENDA_WORD.search(v.path) and len([p for p in v.path.split("/") if p]) >= 2):
            link = urlunsplit(v)
            if link not in links:
                links.append(link)
    hits = []
    for link in links[:MAX_DETAILS]:
        try:
            if radar.ld_events(read_page(link), link, "probe"):
                hits.append(urlsplit(link).path)
        except (OSError, ValueError, UnicodeError):
            continue
        if len(hits) >= 3:
            break
    rx = path_regex(hits) if len(hits) >= 2 else None
    if not rx:
        return None
    # event_path stays open for the probe; finish_row narrows it to the detail pages
    # plus whatever event URLs those pages name.
    return {"adapter": "jsonld_detail", "url": urlunsplit(u._replace(fragment="")), "event_host": u.hostname,
            "event_path": ".*", "detail_link_regex": rx.rstrip("/?") + "/?$", "max_details": 30, "_detail": rx}


def agenda_link(page, url):
    """The site's own agenda page, if the seed is a home page or an event page."""
    u = urlsplit(url)
    best = None
    for a in page.select("a[href]"):
        v = feed.normal_url(urljoin(url, a.get("href") or ""))
        if not v or v.hostname != u.hostname or v.path.rstrip("/") == u.path.rstrip("/"):
            continue
        words = f"{v.path} {a.get_text(' ', strip=True)}"
        if AGENDA_WORD.search(words) and len([p for p in v.path.split("/") if p]) <= 2:
            best = best or urlunsplit(v)
            if re.search(r"agenda|calendar|calendari|events?\b|activitats", words, re.I):
                return urlunsplit(v)
    return best


def detect(url):
    """A draft registry row for the first page (seed, its agenda) that offers a feed."""
    url = final_url(url)
    page = read_page(url)
    if urlsplit(url).hostname in {"luma.com", "lu.ma"}:
        return luma_row(page, url), url
    other = agenda_link(page, url)
    for i, current in enumerate([url] + ([other] if other else [])):
        if i:
            try:
                current = final_url(current)
                page = read_page(current)
            except (OSError, ValueError):
                break
        for finder in (luma_linked_row, ics_row, tribe_row, jsonld_row, detail_row):
            row = finder(page, current)
            if row:
                return row, current
    return None, url


# ── probing ─────────────────────────────────────────────────────────────────


def run_row(row, start, end):
    try:
        from . import generic_sources as generic
    except ImportError:
        import generic_sources as generic
    out = generic.run(row, start, end)
    return out[0] if isinstance(out, tuple) else out


def finish_row(draft, events, organizer, sid, page_url):
    """Narrow ".*" to the event paths actually seen; Barcelona filter for mixed agendas."""
    row = {"id": sid, "organizer": organizer, "enabled": True, **draft}
    detail = row.pop("_detail", "")
    if row["event_path"] == ".*":
        paths = sorted({urlsplit(e.url).path for e in events})
        fallback = urlsplit(row.get("fallback_url", "")).path
        regs = [detail] if detail else []
        rest = [p for p in paths if p != fallback and not (detail and re.fullmatch(detail, p))]
        if rest:
            rx = path_regex(rest)
            if not rx:
                return None
            regs.append(rx)
        if fallback and fallback in paths:
            regs.append(re.escape(fallback.rstrip("/")) + "/?")
        if not regs:
            return None
        row["event_path"] = regs[0] if len(regs) == 1 else "(?:" + "|".join(regs) + ")"
        if fallback not in paths:
            row.pop("fallback_url", None)
    places = [f"{e.venue} {e.address}".strip() for e in events]
    named = [p for p in places if p]
    if named and any(BARCELONA.search(feed._generic.fold(p)) for p in named) and not all(
            BARCELONA.search(feed._generic.fold(p)) for p in named):
        row["barcelona_only"] = True
    registry.check_rows([row])  # the checks the publisher applies
    return row


def relevant_count(events, taste, today):
    try:
        from . import recommend
    except ImportError:
        import recommend
    n = 0
    for e in events:
        if not e.time or feed.unwanted(e.title):
            continue
        ev = {"title": e.title, "organizer": "", "date": e.date, "time": e.time, "venue": e.venue, "summary": ""}
        if any(rx.search(feed._generic.fold(e.title)) for _, w, rx, _ in taste["topics"] if w >= 3) or \
                recommend.score(ev, taste, today)[0] >= taste["min_score"]:
            n += 1
    return n


def probe(c, taken, taste, today):
    """Detect (first time) or re-run (later) one candidate; mutates and returns it."""
    _local.allow = []
    start, end = today, today + timedelta(days=WINDOW_DAYS - 1)
    c["last_probe"] = now_utc().isoformat(timespec="seconds")
    fresh = not c["row"]
    try:
        if c["row"]:
            row = c["row"]
            _local.allow = [(urlsplit(row["url"]).hostname, re.escape(urlsplit(row["url"]).path or "/"))]
            if row["adapter"] == "jsonld_detail":
                _local.allow.append((row["event_host"], row["event_path"]))
            events = run_row(row, start, end)
        else:
            draft, page_url = detect(c["seed_url"])
            if not draft:
                return _park(c, "no_feed", "no machine-readable agenda found", today)
            organizer = c["organizer"] or c["key"]
            if any(r.get("url") == draft["url"] for r in feed._REGISTRY):
                return _park(c, "covered", "same feed as an existing source", today, retry=False)
            draft_row = {"id": "auto-probe", "organizer": organizer, **draft}
            du = urlsplit(draft["url"])
            _local.allow.append((du.hostname, re.escape(du.path or "/")))
            if draft["adapter"] == "jsonld_detail":
                _local.allow.append((draft["event_host"], draft["event_path"]))
            events = [e for e in run_row(draft_row, start, end) if e.time]  # the feed needs a time
            sid = make_id(c["key"], taken)
            row = finish_row(draft, events, organizer, sid, page_url) if events else None
            if not row:
                return _fail(c, f"{draft['adapter']}: no upcoming timed events with a usable link", today)
            taken.add(sid)
            c["row"] = row
    except PermissionError as err:
        return _park(c, "blocked", str(err), today)
    except Exception as err:  # noqa: BLE001 - one site never stops discovery
        if isinstance(err, HTTPError) and err.code in (401, 403, 429):
            return _park(c, "blocked", f"HTTP {err.code}", today)
        return _fail(c, f"{type(err).__name__}: {err}"[:160], today)
    timed = [e for e in events if e.time]
    c["events"], c["relevant"] = len(timed), relevant_count(timed, taste, today)
    if not timed:
        return _fail(c, "no upcoming timed events", today)
    if not c["relevant"]:
        return _park(c, "irrelevant", f"{len(timed)} events, none matching the profile", today)
    if fresh and c["relevant"] < 0.6 * len(timed):
        # A general agenda (a civic centre, a bookshop) only brings the reader's topics.
        c["row"]["filter"] = "|".join(f"(?:{rx.pattern})" for _, w, rx, _ in taste["topics"] if w >= 3)
        registry.check_rows([c["row"]])
    c["failures"], c["note"] = 0, f"{c['row']['adapter']}: {len(timed)} events, {c['relevant']} relevant"
    if today.isoformat() not in c["ok_days"]:
        c["ok_days"] = (c["ok_days"] + [today.isoformat()])[-10:]
    return c


def _fail(c, note, today):
    c["failures"] += 1
    c["note"] = note[:160]
    if c["failures"] >= DROP_AFTER_FAILED_PROBES:
        return _park(c, "no_feed" if not c["row"] else "dropped", note, today)
    return c


def _park(c, state, note, today, retry=True):
    c["state"], c["note"], c["row"] = state, note[:160], None
    c["ok_days"], c["failures"] = [], 0
    c["retry_after"] = (today + timedelta(days=RETRY_DAYS)).isoformat() if retry else ""
    return c


# ── one run ─────────────────────────────────────────────────────────────────


def due(c, today):
    if c["state"] in {"no_feed", "irrelevant", "blocked", "dropped"}:
        return bool(c["retry_after"]) and c["retry_after"] <= today.isoformat()
    if c["state"] == "probing":
        return today.isoformat() not in c["ok_days"] and c["last_probe"][:10] != today.isoformat()
    return False


def review_promoted(candidates, health, today):
    """Demote promoted sources that keep failing in the collector, or stay empty."""
    fixed = {r[0] for sid, r in feed.POLICY.items() if not sid.startswith("auto-")}
    fixed_urls = {r.get("url") for r in feed._REGISTRY if not r["id"].startswith("auto-")}
    for c in candidates.values():
        if c["state"] != "promoted" or not c["row"]:
            continue
        if c["row"]["organizer"] in fixed or c["row"]["url"] in fixed_urls:
            _park(c, "covered", "now a permanent source in data/sources.json", today, retry=False)
            continue
        h = (health or {}).get("sources", {}).get(c["row"]["id"])
        if not h:
            continue
        counts = (h.get("counts") or [])[-DEMOTE_AFTER_EMPTY_DAYS * 4:]
        if h.get("consecutive_failures", 0) >= DEMOTE_AFTER_FAILURES:
            _park(c, "dropped", f"failed {h['consecutive_failures']} collector runs", today)
        elif len(counts) >= DEMOTE_AFTER_EMPTY_DAYS * 4 and not any(counts):
            _park(c, "dropped", f"no events for {DEMOTE_AFTER_EMPTY_DAYS} days", today)


def promote(candidates):
    promoted = [c for c in candidates.values() if c["state"] == "promoted"]
    ready = sorted((c for c in candidates.values()
                    if c["state"] == "probing" and c["row"] and len(c["ok_days"]) >= PROMOTE_AFTER_DAYS),
                   key=lambda c: (-c["relevant"], c["first_seen"]))
    names = {r[0] for sid, r in feed.POLICY.items() if not sid.startswith("auto-")}
    for c in ready[: max(0, MAX_PROMOTED - len(promoted))]:
        if c["row"]["organizer"] in names:
            _park(c, "covered", "organizer already has a source", date.today(), retry=False)
            continue
        c["state"], c["note"] = "promoted", c["note"] or "promoted"
        names.add(c["row"]["organizer"])


def run(previous, seeds, health, taste, today, *, deadline=DEADLINE_SECONDS, probes=MAX_PROBES):
    candidates = {c["key"]: c for c in (previous or {}).get("candidates", [])}
    merge_seeds(candidates, seeds, today)
    review_promoted(candidates, health, today)
    for c in candidates.values():
        if c["state"] in {"no_feed", "irrelevant", "blocked", "dropped"} and due(c, today):
            c["state"] = "probing"
    queue = [c for c in candidates.values() if c["state"] == "probing" and due(c, today)]
    queue.sort(key=lambda c: (not c["row"], "agent" not in c["origins"], c["first_seen"]))
    queue = queue[:probes]
    taken = {c["row"]["id"] for c in candidates.values() if c.get("row")} | set(feed.POLICY)
    if queue:
        # Each probe gets its own copy of the taken ids; _dedupe_ids settles clashes.
        # Each probe works on a copy: one still running at the deadline changes nothing.
        pool = ThreadPoolExecutor(max_workers=WORKERS)
        futures = [pool.submit(probe, json.loads(json.dumps(c)), set(taken), taste, today) for c in queue]
        done, _ = wait(futures, timeout=deadline)
        pool.shutdown(wait=False, cancel_futures=True)
        for fut in done:
            try:
                out = fut.result()
            except Exception as err:  # noqa: BLE001 - a bug on one site keeps the old state
                print(f"probe crashed: {type(err).__name__}: {err}", file=sys.stderr)
                continue
            candidates[out["key"]] = out
    _dedupe_ids(candidates)
    promote(candidates)
    return build(candidates)


def _dedupe_ids(candidates):
    """Parallel probes may pick the same id; later ones are renamed."""
    seen = set(feed.POLICY) - {sid for sid in feed.POLICY if sid.startswith("auto-")}
    for c in sorted(candidates.values(), key=lambda c: (c["state"] != "promoted", c["first_seen"], c["key"])):
        if not c.get("row"):
            continue
        if c["row"]["id"] in seen:
            c["row"]["id"] = make_id(c["key"], seen)
        seen.add(c["row"]["id"])


def build(candidates):
    rows = sorted((c for c in candidates.values()), key=lambda c: (c["state"], c["key"]))
    clean = [{k: c.get(k) for k in CANDIDATE_KEYS} for c in rows]
    return {
        "schema_version": VERSION,
        "generated_at": now_utc().isoformat(timespec="seconds"),
        "sources": [c["row"] for c in clean if c["state"] == "promoted"],
        "candidates": clean,
    }


# ── validation (standard library only) ─────────────────────────────────────


def validate(blob):
    if len(blob) > 3_000_000:
        raise ValueError("discovery file exceeds size bound")
    d = json.loads(blob)
    if not isinstance(d, dict) or set(d) != {"schema_version", "generated_at", "sources", "candidates"} \
            or d["schema_version"] != VERSION or not feed.iso_stamp(d["generated_at"]):
        raise ValueError("unknown discovery format")
    if not isinstance(d["candidates"], list) or len(d["candidates"]) > MAX_CANDIDATES:
        raise ValueError("invalid candidate list")
    if not isinstance(d["sources"], list) or len(d["sources"]) > MAX_PROMOTED:
        raise ValueError("too many promoted sources")
    keys = set()
    for c in d["candidates"]:
        if not isinstance(c, dict) or set(c) != CANDIDATE_KEYS or c["state"] not in STATES or c["key"] in keys:
            raise ValueError("invalid candidate row")
        if c["organizer"] and not feed.text(c["organizer"], 80):
            raise ValueError("unsafe organizer label")
        keys.add(c["key"])
    promoted = [c["row"] for c in d["candidates"] if c["state"] == "promoted"]
    if promoted != d["sources"]:
        raise ValueError("sources must be exactly the promoted candidates")
    for row in d["sources"]:
        if not isinstance(row, dict) or not str(row.get("id", "")).startswith("auto-") \
                or not feed.text(row.get("organizer"), 80):
            raise ValueError("invalid promoted source")
    registry.check_rows(d["sources"])  # ids, adapters, urls and regexes
    return d


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--previous", type=Path, help="Local previous discovery.json")
    parser.add_argument("--validate", type=Path)
    parser.add_argument("--probes", type=int, default=MAX_PROBES)
    args = parser.parse_args()
    if args.validate:
        d = validate(args.validate.read_bytes())
        states = {}
        for c in d["candidates"]:
            states[c["state"]] = states.get(c["state"], 0) + 1
        print(f"Valid discovery file: {len(d['sources'])} promoted, {states}")
        return
    if not args.output:
        parser.error("--output required")
    try:
        from . import recommend
    except ImportError:
        import recommend
    try:
        from . import independent_radar as radar
    except ImportError:
        import independent_radar as radar
    radar.read = probe_read
    today = now_utc().astimezone(feed.MADRID).date()
    previous = validate(args.previous.read_bytes()) if args.previous else None
    if previous is None and not args.previous:
        blob = remote_json(REMOTE)  # a network error stops the run: never forget promotions
        previous = validate(json.dumps(blob).encode()) if blob else None
    seed_files = {}
    for name, url in SEEDS.items():
        try:
            seed_files[name] = remote_json(url)
        except (OSError, ValueError) as err:
            print(f"Seed file {name} unavailable: {err}", file=sys.stderr)
            seed_files[name] = None
    try:
        health = remote_json(HEALTH, 20_000_000)
    except (OSError, ValueError):
        health = None
    out = run(previous, seeds_from(seed_files["agent"], seed_files["editorial"], seed_files["lead"]),
              health, recommend.load_taste(), today, probes=args.probes)
    body = (json.dumps(out, indent=1, ensure_ascii=False) + "\n").encode()
    validate(body)
    args.output.write_bytes(body)
    states = {}
    for c in out["candidates"]:
        states[c["state"]] = states.get(c["state"], 0) + 1
    print(f"Discovery: {len(out['sources'])} promoted sources; candidates {states}")
    for c in out["candidates"]:
        if c["last_probe"][:10] == today.isoformat():
            print(f"  {c['state']:<10} {c['key']:<45} {c['note']}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as err:
        print(f"Discovery not produced: {err}", file=sys.stderr)
        raise SystemExit(1)
