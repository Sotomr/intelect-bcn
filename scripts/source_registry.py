"""Load data/sources.json (standard library only: the publisher imports this)."""

from __future__ import annotations

import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit


# The GitHub repository. In Actions it is always the current one, so renaming the
# repository never breaks the data URLs; elsewhere the default below.
REPO = os.environ.get("GITHUB_REPOSITORY") or "Sotomr/vivere-et-cogitare-bcn"
RAW = f"https://raw.githubusercontent.com/{REPO}/refs/heads/"
API = f"https://api.github.com/repos/{REPO}"
UA = "VivereEtCogitareBCN-Radar/1.0"
REGISTRY = Path(__file__).resolve().parents[1] / "data/sources.json"
PROFILE = Path(__file__).resolve().parents[1] / "data/profile.json"
ADAPTERS = {"tribe_api", "ics", "jsonld", "jsonld_detail", "json_api", "filmoteca", "zumzeig", "mooby"}
ID_RE = re.compile(r"[a-z0-9][a-z0-9-]{1,40}\Z")


def load_registry(path=REGISTRY):
    """Return the enabled registry rows, refusing anything ambiguous."""
    try:
        rows = json.loads(Path(path).read_text(encoding="utf-8"))["sources"]
    except FileNotFoundError:
        return []
    return check_rows(rows)


def check_rows(rows):
    """The enabled rows of a registry list, refusing anything ambiguous."""
    seen_ids, seen_names, out = set(), set(), []
    for row in rows:
        if not row.get("enabled", True):
            continue
        sid, name = row.get("id", ""), row.get("organizer", "")
        if not ID_RE.fullmatch(sid) or sid in seen_ids or not name or name in seen_names:
            raise ValueError(f"invalid or duplicate registry source: {sid!r}")
        if row.get("adapter") not in ADAPTERS:
            raise ValueError(f"{sid}: unknown adapter {row.get('adapter')!r}")
        u = urlsplit(row.get("url", ""))
        if u.scheme != "https" or not u.hostname or not row.get("event_host") or not row.get("event_path"):
            raise ValueError(f"{sid}: url, event_host and event_path are required")
        if row.get("fallback_url") and not re.fullmatch(row["event_path"], urlsplit(row["fallback_url"]).path):
            raise ValueError(f"{sid}: fallback_url must satisfy event_path")
        for key in ("event_path", "filter", "exclude", "detail_link_regex"):
            if row.get(key):
                re.compile(row[key])
        seen_ids.add(sid)
        seen_names.add(name)
        out.append(row)
    return out


def policy_rows(rows):
    """(organizer, fetch host, crawl path regex, event host, event path) per source."""
    out = {}
    for row in rows:
        u = urlsplit(row["url"])
        out[row["id"]] = (row["organizer"], u.hostname, re.escape(u.path or "/"),
                          row["event_host"], row["event_path"])
    return out


def detail_fetch_rows(rows):
    """Detail pages a jsonld_detail source is allowed to open (host, path regex)."""
    return [(row["event_host"], row["event_path"]) for row in rows if row["adapter"] == "jsonld_detail"]


def fold(value):
    """Lowercase, accents stripped, punctuation kept (profile regexes match on this)."""
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", str(value or "").casefold())
                   if not unicodedata.combining(c))


def load_profile(path=PROFILE):
    """(disabled source ids, compiled title exclusion or None) from data/profile.json."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return frozenset(), None
    disabled = frozenset(data.get("disabled_sources") or [])
    patterns = [p for p in (data.get("exclude_titles") or {}).values() if p]
    return disabled, (re.compile("|".join(f"(?:{p})" for p in patterns)) if patterns else None)


def load_editorial_profile(path=PROFILE):
    """(kinds, topics, hosts) the reader never wants in the editorial file."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8")).get("editorial") or {}
    except FileNotFoundError:
        data = {}
    return (frozenset(data.get("drop_kinds") or []), frozenset(data.get("drop_topics") or []),
            frozenset(data.get("drop_hosts") or []))
