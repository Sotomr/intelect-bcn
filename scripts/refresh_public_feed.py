"""Build the display-safe public Intelect BCN feed from bounded organizer pages.

No raw HTML, organizer descriptions, private access notes, people details or social
leads are exported. Source failures are distinct from an authoritative empty feed.
"""

from __future__ import annotations

import argparse
import base64
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re
import sys
import time
import unicodedata
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from zoneinfo import ZoneInfo

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


VERSION = 1
MADRID = ZoneInfo("Europe/Madrid")
MAX_DOCUMENT_BYTES = 2_500_000
CONTEXT = 'https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/current-events.json'
CONTENT_API = 'https://api.github.com/repos/Sotomr/intelect-bcn/contents/current-events.json?ref=intelect-feed'
BRANCH_API = 'https://api.github.com/repos/Sotomr/intelect-bcn/branches/intelect-feed'
HEALTH_URL = 'https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/source-health.json'
MAX_BYTES = 2_500_000
MAX_EVENTS = 1500
MAX_STALE_DAYS = 7
TIME_RE = re.compile(r"(?:[01]\d|2[0-3]):[0-5]\d\Z")
ISO_RE = re.compile(r"\d{4}-\d{2}-\d{2}\Z")
FORBIDDEN_PATH = re.compile(r"(?:^|/)(?:login|sign.?in|account|private|admin|user|wp-admin)(?:/|$)", re.I)

# (organizer label, fetch host, allowed crawler path regex, allowed event host/path).
POLICY = {
    "ateneu": ("Ateneu Barcelonès", "ateneubcn.cat", r"/programacio/?", "ateneubcn.cat", r"/activitats/[^/]+/?"),
    "begudes-official": ("Begudes amb Classe", "begudesambclasse.cat", r"/", "ticketing.cat", r"/begudes-amb-classe-begudes-amb-classe/[^/]+/?"),
    "ateneu-enciclopedic": ("Ateneu Enciclopèdic Popular", "ateneuenciclopedicpopular.org", r"/activitats/llista/?", "ateneuenciclopedicpopular.org", r"/activitat/[^/]+/?"),
    "canodrom": ("Comunitat Canòdrom", "comunitat.canodrom.barcelona", r"/meetings/?", "comunitat.canodrom.barcelona", r"/(?:assemblies|conferences|processes)/[A-Za-z0-9-]+/f/\d+/meetings/\d+/?"),
    "cafes-ub": ("Cafès Científics UB", "lanitdelarecerca.cat", r"/(?:[A-Za-z0-9-]+/?)?", "lanitdelarecerca.cat", r"/[A-Za-z0-9-]+/?"),
    "larc": ("Laboratori de Reflexió Cultural", "larc.cat", r"/es/?", "larc.cat", r"/es/[A-Za-z0-9-]+/?"),
    "tertulia-atomica": ("CCCB · Tertulia Atómica", "www.cccb.org", r"/es/w/actividades/tertulia-atomica/?", "www.cccb.org", r"/es/w/actividades/tertulia-atomica/?"),
    "biap": ("BIAP", "biap.ub.edu", r"/wp-json/tribe/events/v1/events/?", "biap.ub.edu", r"/(?:event|events|calendar)/[^/]+/?"),
    "can-carol": ("Can Carol", "cancarol.cat", r"/events(?:/[A-Za-z0-9-]+)?/?", "cancarol.cat", r"/events/[^/]+/?"),
    "icrea": ("ICREA", "www.icrea.cat", r"/(?:agenda|[a-z0-9-]+)/?", "www.icrea.cat", r"/[a-z0-9-]+/?"),
    "crm": ("Centre de Recerca Matemàtica", "www.crm.cat", r"/(?:events-calendar|[a-z0-9-]+)/?", "www.crm.cat", r"/[a-z0-9-]+/?"),
    "villa-urania": ("Vil·la Urània", "ajuntament.barcelona.cat", r"/ccivics/vil\.laurania/l/13/4320/activitats-de-divulgacio-cientifica/?",
                     "ajuntament.barcelona.cat", r"/ccivics/vil\.laurania/p/\d+(?:/[a-z0-9-]+)?/?"),
    "cccb": ("CCCB", "www.cccb.org", r"/ca/(?:calendari|w/activitats/[A-Za-z0-9-]+)/?", "www.cccb.org", r"/ca/w/activitats/[A-Za-z0-9-]+/?"),
    "iccub": ("ICCUB", "icc.ub.edu", r"/(?:events|event/[a-z0-9-]+)/?", "icc.ub.edu", r"/event/[a-z0-9-]+/?"),
}
try:
    from . import source_registry as _generic
except ImportError:
    import source_registry as _generic
# Declarative sources (data/sources.json) join the hand-written ones above.
_REGISTRY = _generic.load_registry()
for _sid, _row in _generic.policy_rows(_REGISTRY).items():
    if _sid in POLICY or any(_row[0] == r[0] for r in POLICY.values()):
        raise ValueError(f"registry source {_sid} duplicates a built-in source")
    POLICY[_sid] = _row
# The user's profile (data/profile.json) switches whole sources off and hides
# topics they don't want, across every source.
DISABLED, PROFILE_EXCLUDE = _generic.load_profile()
_REGISTRY = [row for row in _REGISTRY if row["id"] not in DISABLED]
for _sid in DISABLED:
    POLICY.pop(_sid, None)
# Endpoints the collector may open: every listing, plus detail pages of jsonld_detail sources.
FETCH_ALLOW = [(row[1], row[2]) for row in POLICY.values()] + _generic.detail_fetch_rows(_REGISTRY)


def add_registry(rows):
    """Join sources found by scripts/discover_sources.py (ids "auto-…") for this run.

    They pass the same registry checks, may not reuse a built-in id or organizer,
    and the profile can still switch them off.
    """
    names = {r[0] for r in POLICY.values()}
    added = []
    for sid, policy in _generic.policy_rows(rows).items():
        if not sid.startswith("auto-") or sid in POLICY or policy[0] in names or sid in DISABLED:
            continue
        POLICY[sid] = policy
        SOURCES_BY_NAME[policy[0]] = sid
        names.add(policy[0])
        added.append(next(r for r in rows if r["id"] == sid))
    _REGISTRY.extend(added)
    FETCH_ALLOW.extend((POLICY[r["id"]][1], POLICY[r["id"]][2]) for r in added)
    FETCH_ALLOW.extend(_generic.detail_fetch_rows(added))
    return [r["id"] for r in added]


EMPTY_CONFIRMS = set()  # No current parser attests that an empty listing is authoritative.
INFO_FAILURE = {"unavailable", "partial", "scope_miss", "validation_rejected"}


def unwanted(title):
    return bool(PROFILE_EXCLUDE and isinstance(title, str) and PROFILE_EXCLUDE.search(_generic.fold(title)))
SOURCES_BY_NAME = {row[0]: k for k, row in POLICY.items()}


def iso_day(value):
    if not isinstance(value, str) or not ISO_RE.fullmatch(value):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def iso_stamp(value):
    try:
        d = datetime.fromisoformat(value)
        return d.astimezone(timezone.utc) if d.tzinfo else None
    except (ValueError, TypeError):
        return None


def text(value, limit):
    if not isinstance(value, str):
        return ""
    normalized = unicodedata.normalize("NFC", value)
    if any((unicodedata.category(c) in {"Cf", "Cc"} and c not in "\t\r\n") or c in "<>" for c in normalized):
        return ""
    clipped = " ".join(normalized.split())
    return clipped if len(clipped) <= limit else ""


def normal_url(value, *, keep_query=False, max_len=400):
    if (not isinstance(value, str) or len(value) > max_len
            or "\\" in value or any(c.isspace() or ord(c) < 33 for c in value)):
        return None
    try:
        u = urlsplit(value)
        if (u.scheme == "https" and u.hostname and not u.username and not u.password
                and not u.port and u.netloc == u.hostname
                and not FORBIDDEN_PATH.search(u.path)
                and not re.search(r"%(?:00|0a|0d|2e|2f|5c)|(?:^|/)\.\.?(?:/|$)", u.path, re.I)):
            return u if keep_query else u._replace(query="", fragment="")
    except ValueError:
        pass
    return None


def event_url(value, sid):
    u = normal_url(value)
    if u and sid in POLICY and u.hostname == POLICY[sid][3] and re.fullmatch(POLICY[sid][4], u.path):
        return urlunsplit(u)
    return ""


def register_url(value, sid):
    if sid == "tertulia-atomica":
        ticket = normal_url(value, keep_query=True)
        if ticket and ticket.hostname == "entrades.cccb.org" and ticket.path == "/muslinkIV/index.jsp" and not ticket.fragment:
            pairs = [part.partition("=") for part in ticket.query.split("&")]
            fields = {key: val for key, eq, val in pairs if eq}
            constants = {"nom_cache": "CCCB", "property": "CCCB"}
            language = fields.pop("lang", "")
            code = fields.pop("codiActiv", "")
            if (len(pairs) == 4 and fields == constants and language in {"1", "2"}
                    and re.fullmatch(r"[1-9][0-9]{0,8}", code)):
                return f"https://entrades.cccb.org/muslinkIV/index.jsp?codiActiv={code}&lang={language}&nom_cache=CCCB&property=CCCB"
    same = event_url(value, sid)
    if same:
        return same
    u = normal_url(value)
    if (u and sid == "deep-dive-lectures" and u.hostname == "luma.com"
            and re.fullmatch(r"/[A-Za-z0-9][A-Za-z0-9-]{2,100}/?", u.path)):
        return urlunsplit(u)
    return ""


def fetch_document(url, *, json_data=False, calendar_data=False, allow=None):
    """Check exact allowlisted endpoints and robots; never follow redirects."""
    u = normal_url(url, keep_query=True, max_len=2000)  # open-data queries are long
    if not u or not any(
            u.hostname == host and re.fullmatch(path, u.path)
            for host, path in (FETCH_ALLOW if allow is None else allow)):
        raise ValueError("outside public feed endpoint allowlist")
    if not robots_allowed(url):
        raise ValueError("robots policy prohibits this organizer endpoint")
    accept = "text/calendar" if calendar_data else "application/json" if json_data else "text/html"
    req = Request(url, headers={"User-Agent": "IntelectBCN-Radar/1.0", "Accept": accept})
    with build_opener(NoRedirect()).open(req, timeout=16) as resp:
        b = resp.read(MAX_DOCUMENT_BYTES + 1)
        if len(b) > MAX_DOCUMENT_BYTES:
            raise ValueError("organizer response exceeds bound")
        body = b.decode(resp.headers.get_content_charset() or "utf-8", errors="replace")
    if calendar_data:
        return b
    if json_data:
        return json.loads(body)
    from bs4 import BeautifulSoup
    try:
        from .public_discovery import check_page
    except ImportError:
        from public_discovery import check_page
    doc = BeautifulSoup(body, "html.parser")
    check_page(doc)
    return doc


def longest_match(rp):
    """Python's parser applies the first matching rule; robots.txt (RFC 9309, Google)
    applies the most specific one. With "Allow: /" before "Disallow: /api/", the stdlib
    would allow /api/. Sorting each group's rules longest-first gives the standard result."""
    for entry in list(rp.entries) + ([rp.default_entry] if rp.default_entry else []):
        entry.rulelines.sort(key=lambda r: (len(r.path), r.allowance), reverse=True)  # tie: allow wins
    return rp


@lru_cache(maxsize=256)
def _robots(netloc):
    """One robots.txt read per host and run (not one per page)."""
    from urllib.robotparser import RobotFileParser
    try:
        from .public_discovery import get, Restricted
    except ImportError:
        from public_discovery import get, Restricted
    rp = RobotFileParser()
    # A timeout or 5xx on robots.txt is a blip, not a refusal: retry before giving up
    # (it used to sink whole sources such as the Ateneu for a run).
    for attempt in range(3):
        try:
            rp.parse(get(f"https://{netloc}/robots.txt", timeout=8).splitlines())
            return longest_match(rp)
        except HTTPError as err:
            if err.code in (404, 410):
                return None
            if (err.code == 429 or err.code >= 500) and attempt < 2:
                time.sleep(2 + 4 * attempt)
                continue
            raise Restricted("robots policy not readable") from err
        except OSError as err:
            if attempt < 2:
                time.sleep(2 + 4 * attempt)
                continue
            raise Restricted("robots policy unavailable (no page fetched)") from err
    return rp


def robots_allowed(url):
    rp = _robots(urlsplit(url).netloc)
    return rp is None or rp.can_fetch("IntelectBCN-Radar/1.0", url)


def stable_id(sid, url, day, hh, title):
    key = "\x1f".join((sid, url.rstrip("/"), day, hh, title.casefold()))
    return hashlib.sha256(key.encode()).hexdigest()[:24]


def candidate_fields(e, start, end, now):
    sid = SOURCES_BY_NAME.get(e.get("source"))
    if not sid or not text(e.get("evidence"), 160):
        return None
    title = text(e.get("title"), 200)
    venue = text(e.get("venue"), 160)
    day = iso_day(e.get("date"))
    hh = e.get("time")
    end_time = e.get("end_time") or ""
    url = event_url(e.get("url"), sid)
    if (not all((title, url, day, hh)) or not isinstance(hh, str)
            or not TIME_RE.fullmatch(hh) or not start <= day <= end
            or (day == now.date() and hh <= now.strftime("%H:%M"))):
        return None
    if not isinstance(end_time, str) or not TIME_RE.fullmatch(end_time) or end_time <= hh:
        end_time = ""
    if sid == "deep-dive-lectures" and e.get("door_time") == hh:
        clock_kind = "doors"
    else:
        clock_kind = "starts"
    # Missing/merely generic location remains blank; don't invent a venue.
    return {
        "id": stable_id(sid, url, day.isoformat(), hh, title), "source_id": sid,
        "organizer": POLICY[sid][0], "title": title, "date": day.isoformat(), "time": hh,
        "time_kind": clock_kind, "end_time": end_time, "venue": venue, "url": url,
        "registration_url": register_url(e.get("registration"), sid),
        "source_status": "current", "verified_at": now.astimezone(timezone.utc).isoformat(),
    }


def clean_records(records, start, end, now):
    rows = {sid: [] for sid in POLICY}
    rejected = {sid: 0 for sid in POLICY}
    seen = set()
    for e in records[:2000]:
        if not isinstance(e, dict):
            continue
        sid = SOURCES_BY_NAME.get(e.get("source"))
        if not sid or unwanted(e.get("title")):
            continue
        # Out-of-window and already passed listings are expected and not a validator failure.
        d, hh = iso_day(e.get("date")), e.get("time")
        if d and (not start <= d <= end or d == now.date() and isinstance(hh, str)
                  and TIME_RE.fullmatch(hh) and hh <= now.strftime("%H:%M")):
            continue
        val = candidate_fields(e, start, end, now)
        if not val:
            rejected[sid] += 1
            continue
        if val["id"] not in seen:
            rows[sid].append(val)
            seen.add(val["id"])
    return rows, rejected


def fuzzy_token(value):
    return re.sub(r"[^\w]+", " ", "".join(c for c in unicodedata.normalize("NFD", value.casefold())
                                          if not unicodedata.combining(c))).strip()


def dedupe(events):
    """Prefer current over retained when each dated venue/title actually matches."""
    unique = {}
    for e in sorted(events, key=lambda x: (x["source_status"] != "current", not x["registration_url"], x["source_id"])):
        key = (e["date"], e["time"], fuzzy_token(e["title"]), fuzzy_token(e["venue"])) if e["venue"] else (e["id"],)
        unique.setdefault(key, e)
    return sort_events(unique.values())


def sort_events(values):
    return sorted(values, key=lambda e: (e["date"], e["time"], e["source_id"], e["id"]))


def active(e, start, end, now):
    day = iso_day(e.get("date"))
    return day and start <= day <= end and (
        day != now.date() or e["time"] > now.strftime("%H:%M"))


def update(raw, previous, now, days, dead=frozenset()):
    local = now.astimezone(MADRID)
    checked = now.astimezone(timezone.utc).isoformat()
    start, end = local.date(), local.date() + timedelta(days=days - 1)
    rows, bad = clean_records(raw["candidates"], start, end, local)
    # A page the organizer has removed (404/410, bounced to the homepage) is not shown.
    rows = {sid: [{**e, "registration_url": "" if e["registration_url"] in dead else e["registration_url"]}
                  for e in got if e["url"] not in dead] for sid, got in rows.items()}
    prev_sources = {s["id"]: s for s in previous["sources"]} if previous else {}
    new_sources = {s["id"]: s["status"] for s in raw["sources"] if s["id"] in POLICY}
    prior_rows = {sid: [] for sid in POLICY}
    if previous:
        for e in previous["events"]:
            prior_rows[e["source_id"]].append(e)
    events, statuses, successes = [], [], 0
    for sid, spec in POLICY.items():
        state = new_sources.get(sid, "unavailable")
        if state not in {"ok", "partial", "unavailable", "no_dated_candidates"}:
            state = "unavailable"
        if bad[sid] and state == "ok":
            state = "partial" if rows[sid] else "validation_rejected"
        if state == "no_dated_candidates" and sid not in EMPTY_CONFIRMS:
            state = "scope_miss"
        if state == "ok" and not rows[sid]:
            # A structurally healthy source that returned only past sessions is still
            # not evidence that all its prior public listings were withdrawn.
            state = "scope_miss"
        old = prev_sources.get(sid, {})
        accepted = rows[sid] if state in {"ok", "partial"} else []
        ids = {e["id"] for e in accepted}
        # A known slot with a newly confirmed time replaces its older time. If
        # either listing has multiple sessions, don't guess which was changed.
        def slot(e):
            return e["url"], e["date"], fuzzy_token(e["title"])

        new_slots = Counter(slot(e) for e in accepted)
        active_prior = [e for e in prior_rows[sid] if active(e, start, end, local)]
        old_slots = Counter(slot(e) for e in active_prior)
        retained = [
            {**e, "source_status": "last_known"}
            for e in active_prior
            if e["id"] not in ids and e["url"] not in dead and not unwanted(e["title"])
            and not (new_slots[slot(e)] == old_slots[slot(e)] == 1)
            and now - iso_stamp(e["verified_at"]) <= timedelta(days=MAX_STALE_DAYS)
        ]
        if state == "ok" and retained:
            state = "partial"
        current = state == "ok"
        last_success = checked if current else old.get("last_success_at", "")
        if current or accepted:
            successes += 1
        events.extend([*accepted, *retained])
        statuses.append({
            "id": sid, "organizer": spec[0], "url": "https://" + spec[1],
            "status": state, "checked_at": checked, "last_success_at": last_success,
            "retained": len(retained), "count": len(accepted),
        })
    # Do not publish a fake empty current guide after a first-run total source outage.
    if not successes and not previous:
        raise ValueError("no publishable first-run observations: no feed produced; " +
                         ", ".join(f"{s['id']}={s['status']}" for s in statuses))
    feed = {
        "schema_version": VERSION, "checked_at": checked, "timezone": "Europe/Madrid",
        "window": {"start": start.isoformat(), "end": end.isoformat()},
        "status": ("unavailable" if not successes else
                   "partial" if any(s["status"] in INFO_FAILURE for s in statuses) else "current"),
        "events": dedupe(events)[:MAX_EVENTS], "sources": statuses,
    }
    validate(feed)
    return feed


EVENT_KEYS = {"id", "source_id", "organizer", "title", "date", "time", "time_kind", "end_time", "venue",
              "url", "registration_url", "source_status", "verified_at"}
SOURCE_KEYS = {"id", "organizer", "url", "status", "checked_at", "last_success_at", "retained", "count"}
FEED_KEYS = {"schema_version", "checked_at", "timezone", "window", "status", "events", "sources"}


def validate(feed, *, complete=True):
    """Validate the artifact again in the separate publisher, before using write scope.

    A previous feed (complete=False) may predate a newly added source; every
    feed this script writes or publishes must list every current source.
    """
    if not isinstance(feed, dict) or set(feed) != FEED_KEYS or feed["schema_version"] != VERSION:
        raise ValueError("unknown feed format")
    if feed["timezone"] != "Europe/Madrid" or feed["status"] not in {"partial", "current", "unavailable"}:
        raise ValueError("invalid feed timezone/status")
    checked = iso_stamp(feed["checked_at"])
    win = feed["window"]
    if not checked or not isinstance(win, dict) or set(win) != {"start", "end"}:
        raise ValueError("invalid checked date or window")
    start, end = iso_day(win["start"]), iso_day(win["end"])
    if not start or not end or not 1 <= (end-start).days <= 129 or start != checked.astimezone(MADRID).date():
        raise ValueError("invalid date window")
    events, sources = feed["events"], feed["sources"]
    if (not isinstance(events, list) or not isinstance(sources, list) or len(events) > MAX_EVENTS
            or len(sources) > len(POLICY) or (complete and len(sources) != len(POLICY))):
        raise ValueError("feed exceeds schema bounds")
    seen = set()
    for s in sources:
        if not isinstance(s, dict) or set(s) != SOURCE_KEYS or s.get("id") not in POLICY or s["id"] in seen:
            raise ValueError("invalid source fields")
        row = POLICY[s["id"]]
        last_s = iso_stamp(s["last_success_at"])
        if (s["organizer"] != row[0] or s["url"] != "https://" + row[1] or s["checked_at"] != feed["checked_at"]
                or (s["last_success_at"] != "" and (not last_s or last_s > checked))
                or s["status"] not in INFO_FAILURE | {"ok", "no_dated_candidates"}
                or any(type(s[k]) is not int or s[k] < 0 or s[k] > 2000 for k in ("count", "retained"))):
            raise ValueError("invalid source values")
        seen.add(s["id"])
    seen = set()
    smap = {s["id"]: s for s in sources}
    for e in events:
        if not isinstance(e, dict) or set(e) != EVENT_KEYS or e.get("source_id") not in smap:
            raise ValueError("invalid event fields")
        sid = e["source_id"]
        stamp = iso_stamp(e["verified_at"])
        if (not stamp or not isinstance(e["time"], str) or not TIME_RE.fullmatch(e["time"])
                or (e["end_time"] != "" and (not isinstance(e["end_time"], str) or not TIME_RE.fullmatch(e["end_time"]) or e["end_time"] <= e["time"]))
                or not active(e, start, end, checked.astimezone(MADRID))
                or e["organizer"] != POLICY[sid][0] or not text(e["title"], 200)
                or e["title"] != text(e["title"], 200) or e["venue"] != text(e["venue"], 160)
                or e["url"] != event_url(e["url"], sid)
                or not e["url"] or e["registration_url"] != register_url(e["registration_url"], sid)
                or e["time_kind"] not in {"starts", "doors"}
                or e["source_status"] not in {"current", "last_known"}
                or (e["source_status"] == "current" and (
                    stamp != checked or smap[sid]["status"] not in {"ok", "partial"}))
                or (e["source_status"] == "last_known" and (
                    stamp > checked or checked - stamp > timedelta(days=MAX_STALE_DAYS)
                    or smap[sid]["status"] not in INFO_FAILURE))
                or e["id"] != stable_id(sid, e["url"], e["date"], e["time"], e["title"])
                or e["id"] in seen):
            raise ValueError("invalid, stale, or untrusted event values")
        seen.add(e["id"])
    return feed


HEALTH_KEYS = {"schema_version", "updated_at", "sources", "links", "daily"}


def validate_health(blob):
    """Structural check of source-health.json before the publisher commits it."""
    if len(blob) > 8 * MAX_BYTES:
        raise ValueError("health file exceeds size bound")
    h = json.loads(blob)
    if not isinstance(h, dict) or set(h) != HEALTH_KEYS or h["schema_version"] != 1 or not iso_stamp(h["updated_at"]):
        raise ValueError("unknown health format")
    if not isinstance(h["sources"], dict) or not set(h["sources"]) <= set(POLICY):
        raise ValueError("health lists unknown sources")
    for s in h["sources"].values():
        if not isinstance(s, dict) or not isinstance(s.get("counts"), list) or len(s["counts"]) > 100:
            raise ValueError("invalid health source row")
        if any(isinstance(v, str) and not text(v, 200) and v for v in s.values()):
            raise ValueError("unsafe text in health source row")
    if not isinstance(h["links"], dict) or any(
            not normal_url(u, keep_query=True) or not isinstance(v, dict) or v.get("status") not in {"ok", "gone", "unknown"}
            for u, v in h["links"].items()):
        raise ValueError("invalid health link row")
    if not isinstance(h["daily"], list) or len(h["daily"]) > 120:
        raise ValueError("invalid health daily log")
    return h


def previous_response(url, max_bytes):
    req = Request(url, headers={"User-Agent": "IntelectBCN-Radar/1.0", "Cache-Control": "no-cache"})
    with build_opener(NoRedirect()).open(req, timeout=12) as res:
        return res.read(max_bytes + 1)


def previous_remote():
    try:
        return load_feed_bytes(previous_response(CONTEXT, MAX_BYTES), complete=False)
    except OSError:
        # A CDN 404 can persist briefly after a valid branch publish. Fall back
        # to GitHub's independent public API instead of treating 404 as no prior.
        pass
    try:
        response = previous_response(CONTENT_API, MAX_BYTES * 2)
    except HTTPError as err:
        if err.code != 404:
            raise
        # Only a missing branch (not a missing file on an existing branch)
        # qualifies as first run. Other transport failures stop publication.
        try:
            previous_response(BRANCH_API, 64_000)
        except HTTPError as branch_error:
            if branch_error.code == 404:
                return None
            raise
        raise ValueError("existing feed branch has no readable prior feed")
    if len(response) > MAX_BYTES * 2:
        raise ValueError("prior feed API response exceeds bound")
    obj = json.loads(response)
    if (not isinstance(obj, dict) or obj.get("path") != "current-events.json"
            or obj.get("encoding") != "base64" or not isinstance(obj.get("content"), str)):
        raise ValueError("invalid prior feed API response")
    return load_feed_bytes(base64.b64decode("".join(obj["content"].split()), validate=True), complete=False)


def load_feed_bytes(blob, *, complete=True):
    if len(blob) > MAX_BYTES:
        raise ValueError("feed exceeds output size bound")
    feed = json.loads(blob)
    if not complete and isinstance(feed, dict):
        # A source switched off, or moved to another endpoint, since the previous run
        # is simply forgotten: its old links no longer match the current policy.
        if isinstance(feed.get("sources"), list):
            moved = {s.get("id") for s in feed["sources"] if isinstance(s, dict) and s.get("id") in POLICY
                     and s.get("url") != "https://" + POLICY[s["id"]][1]}
            feed["sources"] = [s for s in feed["sources"]
                               if not isinstance(s, dict) or (s.get("id") in POLICY and s.get("id") not in moved)]
        else:
            moved = set()
        if isinstance(feed.get("events"), list):
            feed["events"] = [e for e in feed["events"] if not isinstance(e, dict)
                              or (e.get("source_id") in POLICY and e.get("source_id") not in moved)]
    return validate(feed, complete=complete)


def previous_health():
    """The orchestrator's memory; a missing or unreadable file only resets history."""
    try:
        from . import orchestrator
    except ImportError:
        import orchestrator
    try:
        return orchestrator.load_health(previous_response(HEALTH_URL, 8 * MAX_BYTES))
    except (OSError, ValueError):
        return orchestrator.empty_health()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", type=Path, help="Local previous valid feed for a fixture/developer run")
    parser.add_argument("--previous-health", type=Path, help="Local previous source-health.json")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--health-output", type=Path, help="Where to write source-health.json")
    parser.add_argument("--report", type=Path, help="Where to write a Markdown health report")
    parser.add_argument("--validate", type=Path, help="Validate the feed only, no network")
    parser.add_argument("--validate-health", type=Path, help="With --validate: also check source-health.json")
    parser.add_argument("--discovered", type=Path,
                        help="discovery.json: promoted sources from scripts/discover_sources.py")
    parser.add_argument("--days", type=int, default=120)
    parser.add_argument("--no-link-check", action="store_true")
    args = parser.parse_args()
    if args.discovered and args.discovered.exists():
        added = add_registry(_generic.load_registry(args.discovered))
        print(f"Discovered sources joined: {len(added)}")
    if args.validate:
        out = load_feed_bytes(args.validate.read_bytes())
        print(f"Valid feed: {len(out['events'])} events, {len(out['sources'])} sources, {out['status']}")
        if args.validate_health:
            h = validate_health(args.validate_health.read_bytes())
            print(f"Valid health file: {len(h['sources'])} sources, {len(h['links'])} links")
        return
    if not args.output or not 2 <= args.days <= 130:
        parser.error("--output required and --days between 2 and 130")
    try:
        from . import orchestrator
        from . import independent_radar as radar
    except ImportError:
        import orchestrator
        import independent_radar as radar
    now = datetime.now(timezone.utc)
    today = now.astimezone(MADRID).date()
    previous = load_feed_bytes(args.previous.read_bytes(), complete=False) if args.previous else previous_remote()
    if previous and iso_stamp(previous["checked_at"]) > now:
        raise ValueError("previous public feed is newer than current run")
    health = (orchestrator.load_health(args.previous_health.read_bytes()) if args.previous_health
              else previous_health())
    radar.read = fetch_document
    raw = orchestrator.collect(today, today + timedelta(days=args.days - 1), registry=_REGISTRY,
                               only=set(POLICY))
    links = {}
    if not args.no_link_check:
        urls = {e.get("url") for e in raw["candidates"]} | {e.get("registration") for e in raw["candidates"]}
        if previous:
            urls |= {e["url"] for e in previous["events"]} | {e["registration_url"] for e in previous["events"]}
        urls = {u for u in urls if isinstance(u, str) and normal_url(u)}
        links = orchestrator.check_links(urls, health["links"], now, robots_allowed_safe)
    feed = update(raw, previous, now, args.days, dead=orchestrator.dead_links(links))
    body = (json.dumps(feed, indent=2, ensure_ascii=False) + "\n").encode()
    load_feed_bytes(body)
    args.output.write_bytes(body)
    health = orchestrator.update_health(health, feed, raw, links, now)
    if args.health_output:
        args.health_output.write_text(json.dumps(health, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    if args.report:
        args.report.write_text(orchestrator.report(health), encoding="utf-8")
    print(f"Prepared {len(feed['events'])} validated events across {len(feed['sources'])} sources; {feed['status']}.")
    print(f"Links checked: {len(links)}, gone: {len(orchestrator.dead_links(links))}")
    for s in feed["sources"]:
        print(f"{s['id']}: {s['status']} {s['count']} current, {s['retained']} retained")


def robots_allowed_safe(url):
    try:
        return robots_allowed(url)
    except (OSError, ValueError):
        return False


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as err:
        print(f"Feed not produced: {err}", file=sys.stderr)
        raise SystemExit(1)
