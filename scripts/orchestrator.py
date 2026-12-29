"""Run every organizer source with retries, time budgets, health tracking and link checks.

The orchestrator is what keeps coverage stable from one day to the next:

* every source (hand-written parsers + data/sources.json) runs in parallel with a
  per-source time budget, so one slow website can't sink the whole run;
* transient failures (timeouts, resets, HTTP 429/5xx) are retried with backoff;
  permanent ones (403/404, robots, access challenges) are not;
* a small health file remembers each source's recent history (consecutive
  failures, last success, event counts) and a day-by-day coverage log, so a
  silent drop shows up as an alert instead of an emptier programme;
* every event link is checked (HEAD, then GET) at most once a day: pages that
  are gone (404/410 or redirected to the homepage) are removed from the feed.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, wait
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
from functools import partial
import http.client
import json
import random
import re
import socket
import statistics
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

try:
    from . import generic_sources as generic
    from . import independent_radar as radar
except ImportError:
    import generic_sources as generic
    import independent_radar as radar


HEALTH_VERSION = 1
SOURCE_BUDGET = 120          # seconds a single source may spend (all its requests)
WORKERS = 8
ATTEMPTS = 3
BACKOFF = (2.0, 6.0)
LINK_RECHECK = timedelta(hours=20)
LINK_WORKERS = 8
LINK_LIMIT = 400             # link checks per run; the rest wait for the next run
HISTORY = 28                 # runs of per-source counts kept (≈ a week at 4 runs/day)
DAILY_DAYS = 90
ALERT_AFTER_FAILURES = 3     # consecutive failed runs before a source is reported
UA = "VivereEtCogitareBCN-Radar/1.0 (public event listings)"

_local = threading.local()


class BudgetExceeded(TimeoutError):
    pass


def transient(err):
    if isinstance(err, HTTPError):
        return err.code == 429 or err.code >= 500
    return isinstance(err, (URLError, TimeoutError, socket.timeout, ConnectionError,
                            http.client.IncompleteRead, http.client.RemoteDisconnected))


def retrying(read, *, attempts=ATTEMPTS, backoff=BACKOFF, sleep=time.sleep):
    """Wrap a reader with retries for transient errors and the per-source deadline."""
    def wrapped(url, **kw):
        for attempt in range(attempts):
            deadline = getattr(_local, "deadline", None)
            if deadline and time.monotonic() > deadline:
                raise BudgetExceeded("source time budget exceeded")
            try:
                return read(url, **kw)
            except Exception as err:  # noqa: BLE001 - re-raised unless transient
                if attempt == attempts - 1 or not transient(err):
                    raise
                pause = backoff[min(attempt, len(backoff) - 1)] * (0.75 + random.random() / 2)
                if deadline and time.monotonic() + pause > deadline:
                    raise
                sleep(pause)
    wrapped.__wrapped__ = read
    return wrapped


def all_jobs(start, end, registry, only=None):
    jobs = radar.builtin_jobs(start, end)
    if only is not None:
        jobs = {k: v for k, v in jobs.items() if k in only}
    for row in registry:
        if row["id"] in jobs:
            raise ValueError(f"registry id {row['id']} collides with a built-in source")
        jobs[row["id"]] = (row["url"], partial(generic.run, row, start, end))
    return jobs


def run_job(key, url, func, budget):
    _local.deadline = time.monotonic() + budget
    began = time.monotonic()
    try:
        data = func()
        events, status, note = data if isinstance(data, tuple) else (data, "ok", "")
        events = [e for e in events if e]
        if not events and status == "ok":
            status = "no_dated_candidates"
        return events, {"id": key, "url": url, "status": status, "count": len(events),
                        "note": radar.clean(note)[:160], "seconds": round(time.monotonic() - began, 1)}
    except Exception as error:  # noqa: BLE001 - one source never stops the run
        return [], {"id": key, "url": url, "status": "unavailable", "count": 0,
                    "note": radar.clean(f"{type(error).__name__}: {error}")[:160],
                    "seconds": round(time.monotonic() - began, 1)}
    finally:
        _local.deadline = None


def collect(start, end, *, registry=None, budget=SOURCE_BUDGET, workers=WORKERS, only=None):
    """Same output shape as independent_radar.collect, for every source."""
    registry = generic.load_registry() if registry is None else registry
    jobs = all_jobs(start, end, registry, only)
    base_read = radar.read
    radar.read = retrying(base_read)
    try:
        pool = ThreadPoolExecutor(max_workers=workers)
        futures = {pool.submit(run_job, key, url, func, budget): (key, url) for key, (url, func) in jobs.items()}
        # Hard stop well after every budget: a hung socket can't hold the run hostage.
        done, pending = wait(futures, timeout=budget * (len(jobs) / workers + 2))
        pool.shutdown(wait=False, cancel_futures=True)
    finally:
        radar.read = base_read
    all_events, status = {}, []
    for fut, (key, url) in futures.items():
        if fut in done:
            records, source = fut.result()
        else:
            records, source = [], {"id": key, "url": url, "status": "unavailable", "count": 0,
                                   "note": "orchestrator deadline", "seconds": None}
        status.append(source)
        for e in records:
            all_events[(e.url, e.date, e.time, radar.fold(e.title))] = asdict(e)
    status += [{"id": key, "url": url, "status": "manual_watch", "count": 0}
               for key, url in radar.WATCH.items()]
    return {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "window": {"starts": start.isoformat(), "ends": end.isoformat(), "tz": "Europe/Madrid"},
        "candidates": sorted(all_events.values(), key=lambda e: (e["date"], e["time"], e["title"])),
        "sources": sorted(status, key=lambda s: s["id"]),
    }


# ── link checks ─────────────────────────────────────────────────────────────


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def probe(url, allows, timeout=10):
    """'ok', 'gone' (404/410 or redirect to the homepage) or 'unknown'."""
    try:
        if not allows(url):
            return "unknown"
    except (OSError, ValueError):
        return "unknown"
    opener = build_opener(_NoRedirect())
    for method in ("HEAD", "GET"):
        req = Request(url, method=method, headers={"User-Agent": UA, "Accept": "text/html"})
        try:
            with opener.open(req, timeout=timeout) as res:
                if method == "GET":
                    res.read(1024)
                return "ok"
        except HTTPError as err:
            if err.code in (301, 302, 303, 307, 308):
                target = urlsplit(err.headers.get("Location") or "")
                # A bare bounce to the homepage means the event page was removed.
                # "/#session" is an anchor on a one-page site: still a live listing.
                if not target.fragment and (target.path in ("", "/") or re.fullmatch(r"/[a-z]{2}/?", target.path)):
                    return "gone"
                return "ok"  # moved within the site: the organizer still serves it
            if err.code in (404, 410):
                return "gone"
            if err.code in (403, 405, 501) and method == "HEAD":
                continue  # some servers refuse HEAD; try a tiny GET
            return "unknown"
        except (OSError, ValueError, http.client.HTTPException):
            return "unknown"
    return "unknown"


def check_links(urls, known, now, allows, *, limit=LINK_LIMIT, workers=LINK_WORKERS, prober=probe):
    """Return {url: {"status", "checked_at"}} for the URLs still in use."""
    result, todo = {}, []
    for url in sorted(set(urls)):
        prev = known.get(url)
        stamp = _stamp(prev.get("checked_at")) if isinstance(prev, dict) else None
        if prev and stamp and now - stamp < LINK_RECHECK and prev.get("status") in {"ok", "gone"}:
            result[url] = prev
        else:
            todo.append(url)
    todo = todo[:limit]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for url, status in zip(todo, pool.map(lambda u: prober(u, allows), todo)):
            prev = known.get(url) if isinstance(known.get(url), dict) else {}
            # One 'unknown' (timeout, 5xx) never overrides an earlier definite answer.
            if status == "unknown" and prev.get("status") in {"ok", "gone"}:
                result[url] = prev
            else:
                result[url] = {"status": status, "checked_at": now.isoformat()}
    return result


def dead_links(links):
    return {url for url, v in links.items() if v.get("status") == "gone"}


# ── health ──────────────────────────────────────────────────────────────────


def _stamp(value):
    try:
        d = datetime.fromisoformat(value)
        return d if d.tzinfo else None
    except (TypeError, ValueError):
        return None


def empty_health():
    return {"schema_version": HEALTH_VERSION, "updated_at": "", "sources": {}, "links": {}, "daily": []}


def load_health(blob):
    try:
        h = json.loads(blob)
    except (TypeError, ValueError):
        return empty_health()
    if not isinstance(h, dict) or h.get("schema_version") != HEALTH_VERSION:
        return empty_health()
    for key, kind in (("sources", dict), ("links", dict), ("daily", list)):
        if not isinstance(h.get(key), kind):
            h[key] = kind()
    return h


FAILED = {"unavailable", "validation_rejected"}


def update_health(health, feed, raw, links, now):
    """Fold one run into the persistent health record and return it."""
    raw_by_id = {s["id"]: s for s in raw["sources"]}
    sources = {}
    for s in feed["sources"]:
        old = health["sources"].get(s["id"], {})
        failed = s["status"] in FAILED
        counts = (old.get("counts") or [])[-(HISTORY - 1):] + [s["count"]]
        sources[s["id"]] = {
            "organizer": s["organizer"],
            "status": s["status"],
            "consecutive_failures": (old.get("consecutive_failures", 0) + 1) if failed else 0,
            "last_ok_at": s["checked_at"] if not failed else old.get("last_ok_at", ""),
            "last_count": s["count"],
            "retained": s["retained"],
            "counts": counts,
            "note": raw_by_id.get(s["id"], {}).get("note", "")[:160],
            "seconds": raw_by_id.get(s["id"], {}).get("seconds"),
        }
    today = now.astimezone(radar.MADRID).date().isoformat()
    producing = sum(1 for s in feed["sources"] if s["count"] or s["retained"])
    entry = {"date": today, "sources_total": len(feed["sources"]),
             "sources_ok": sum(1 for s in feed["sources"] if s["status"] not in FAILED),
             "sources_with_events": producing, "events": len(feed["events"]),
             "dead_links_removed": len(dead_links(links))}
    daily = [d for d in health["daily"] if isinstance(d, dict) and d.get("date") != today]
    daily = (daily + [entry])[-DAILY_DAYS:]
    return {"schema_version": HEALTH_VERSION, "updated_at": now.isoformat(),
            "sources": sources, "links": links, "daily": daily}


def alerts(health):
    """Sources that need a human: failing repeatedly, or silently emptied."""
    out = []
    for sid, s in sorted(health["sources"].items()):
        if sid.startswith("auto-"):
            continue  # discovered sources are demoted automatically, never reported
        counts = s.get("counts") or []
        typical = statistics.median(counts[:-1]) if len(counts) > 4 else 0
        if s.get("consecutive_failures", 0) >= ALERT_AFTER_FAILURES:
            out.append((sid, f"falla {s['consecutive_failures']} execucions seguides ({s.get('note') or s['status']})"))
        elif typical >= 3 and s.get("last_count", 0) == 0:
            out.append((sid, f"ha passat de ~{typical:g} actes a 0 ({s['status']}); potser ha canviat la web"))
    return out


def report(health):
    """Markdown summary for the GitHub job page and the alert issue."""
    lines = ["| Font | Estat | Actes | Retinguts | Fallades seguides | Últim OK | Nota |",
             "|---|---|---:|---:|---:|---|---|"]
    for sid, s in sorted(health["sources"].items(), key=lambda kv: (kv[1]["status"] in FAILED, kv[0])):
        lines.append(f"| {s['organizer']} | {s['status']} | {s['last_count']} | {s['retained']} | "
                     f"{s['consecutive_failures']} | {s['last_ok_at'][:16]} | {s.get('note', '').replace('|', '/')} |")
    daily = health["daily"][-7:]
    trend = "\n".join(f"- {d['date']}: {d['events']} actes · {d['sources_with_events']}/{d['sources_total']} fonts amb actes"
                      f" · {d['dead_links_removed']} enllaços morts retirats" for d in daily)
    warn = alerts(health)
    head = ("### ⚠️ Fonts a revisar\n" + "\n".join(f"- **{sid}**: {why}" for sid, why in warn)
            if warn else "### ✅ Cap font amb fallades repetides ni buidada")
    return f"{head}\n\n### Cobertura (últims dies)\n{trend}\n\n### Detall per font\n" + "\n".join(lines) + "\n"
