"""Discover public organizer channels and event links without publishing any event.

Usage: python scripts/public_discovery.py --output /tmp/intelect-leads.json
Only the explicit seed registry is fetched. Discovered links are never fetched recursively.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, asdict
from datetime import date, datetime, timezone
import unicodedata
import json
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.robotparser import RobotFileParser

from bs4 import BeautifulSoup


UA = "VivereEtCogitareBCN-Radar/1.0"
DEFAULT = Path(__file__).resolve().parents[1] / "data/public_discovery_sources.json"
LIMIT = 2_500_000
TIMEOUT = 12
SEG = r"[A-Za-z0-9][A-Za-z0-9_.-]{1,110}"
SOCIAL_RESERVED = {"about", "app", "calendar", "careers", "contact", "create", "discover",
                   "developers", "explore", "help", "home", "login", "map", "p", "privacy",
                   "terms", "search", "settings", "signup", "stories", "share", "apps", "blog",
                   "cities", "friendship-and-socializing", "meetup-pro", "register", "sitemap",
                   "start", "topics", "meetup", "linktree", "luma"}
GENERIC = {"we use cookies", "human verification", "verify you are human", "just a moment", "access denied"}


class Restricted(ValueError):
    """Robots permission denied or public page displays an access barrier."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


@dataclass(frozen=True)
class Link:
    url: str
    platform: str
    kind: str


@dataclass(frozen=True)
class Observation:
    seed_id: str
    source_url: str
    evidence: str
    relation: str


def norm_secure(base, href):
    try:
        u = urlsplit(urljoin(base, href))
        if (u.scheme == "https" and u.hostname and not u.username
                and not u.password and not u.port):
            return u
    except (ValueError, TypeError):
        pass
    return None


def clean_link(base, href, *, declared_event=False):
    """Explicit route policy; no user IDs in content, private invites or generic platform URLs."""
    u = norm_secure(base, href)
    if not u:
        return None
    h, p = u.hostname.removeprefix("www."), u.path.strip("/")
    parts = p.split("/")
    kind, platform = "", ""
    if h == "luma.com" and len(parts) == 1 and re.fullmatch(SEG, p) and p.lower() not in SOCIAL_RESERVED:
        platform, kind = "luma", "candidate_event" if declared_event else "candidate_platform_page"
    elif h == "meetup.com":
        if parts and re.fullmatch(r"[a-z]{2}(?:-[a-z]{2})?", parts[0], re.I):
            parts.pop(0)
        if parts and re.fullmatch(SEG, parts[0]) and parts[0].lower() not in SOCIAL_RESERVED | {"find"}:
            if len(parts) >= 3 and parts[1] == "events" and re.fullmatch(SEG, parts[2]):
                platform, kind = "meetup", "candidate_event"
                p = "/".join(parts[:3]) + "/"
            elif len(parts) == 1 or parts[1:] in (["events"], ["about"]):
                platform, kind, p = "meetup", "candidate_group", parts[0] + "/"
    elif h == "ticketing.cat" and len(parts) == 2 and all(re.fullmatch(SEG, x) for x in parts):
        platform, kind = "ticketing", "candidate_event"
    elif h in {"eventbrite.com", "eventbrite.es"}:
        if len(parts) == 2 and parts[0] == "e" and re.fullmatch(SEG, parts[1]):
            platform, kind = "eventbrite", "candidate_event"
        elif len(parts) == 2 and parts[0] == "o" and re.fullmatch(SEG, parts[1]):
            platform, kind = "eventbrite", "candidate_group"
    elif h == "linktr.ee" and len(parts) == 1 and re.fullmatch(SEG, p) and p.lower() not in SOCIAL_RESERVED:
        platform, kind = "linktree", "candidate_group"
    elif h.endswith(".substack.com") and h != "www.substack.com":
        if p in ("", "archive", "feed") or re.fullmatch(r"p/" + SEG, p):
            platform, kind = "substack", "candidate_channel"
    elif h == "instagram.com" and len(parts) == 1 and re.fullmatch(SEG, p) and p.lower() not in SOCIAL_RESERVED:
        platform, kind, p = "instagram", "manual_channel_only", p + "/"
    elif h == "t.me":
        # Explicitly disallow invite hashes, /joinchat, /c, and unauthenticated group guessing.
        if parts[:1] == ["s"]:
            parts.pop(0)
        if (1 <= len(parts) <= 2 and re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{3,63}", parts[0] or "")
                and parts[0].lower() not in SOCIAL_RESERVED | {"joinchat", "addstickers", "socks", "proxy"}
                and (len(parts) == 1 or re.fullmatch(r"[1-9]\d*", parts[1]))):
            platform = "telegram"
            kind = "public_post_lead" if len(parts) == 2 else "public_channel_lead"
            p = "s/" + "/".join(parts)
    if not kind:
        return None
    host = u.hostname
    if platform == "meetup":
        host = "www.meetup.com"
    if platform == "instagram":
        host = "www.instagram.com"
    return Link(urlunsplit(("https", host, "/" + p, "", "")), platform, kind)


def get(url, timeout=TIMEOUT):
    """No login, cookies, automation evasion, external redirects or credential-bearing URLs."""
    request = Request(url, headers={"User-Agent": UA, "Accept": "text/html,text/plain"})
    with build_opener(NoRedirect()).open(request, timeout=timeout) as response:
        payload = response.read(LIMIT + 1)
        if len(payload) > LIMIT:
            raise ValueError("response exceeds bound")
        return payload.decode(response.headers.get_content_charset() or "utf-8", errors="replace")


def allows(url):
    u = urlsplit(url)
    rp = RobotFileParser()
    try:
        txt = get(urlunsplit(("https", u.netloc, "/robots.txt", "", "")), timeout=min(TIMEOUT, 5))
    except HTTPError as err:
        if err.code in (404, 410):
            return True
        raise Restricted("robots policy not readable") from err
    except OSError as err:
        raise Restricted("robots policy unavailable (no page fetched)") from err
    rp.parse(txt.splitlines())
    return rp.can_fetch(UA, url)


def _offer_links(node):
    if isinstance(node, dict):
        t = node.get("@type", [])
        if t == "Event" or isinstance(t, list) and "Event" in t:
            offers = node.get("offers", [])
            for o in offers if isinstance(offers, list) else [offers]:
                if isinstance(o, dict) and isinstance(o.get("url"), str):
                    yield o["url"], "organizer JSON-LD event offer", True
        for key in ("@graph", "mainEntity", "itemListElement", "item"):
            if key in node:
                yield from _offer_links(node[key])
    elif isinstance(node, list):
        for v in node:
            yield from _offer_links(v)


def html_links(doc, seed):
    if seed["id"] == "begudes":
        try:
            from .independent_radar import begudes_records
        except ImportError:
            from independent_radar import begudes_records
        for row in begudes_records(doc):
            url = row.get("entrades")
            if isinstance(url, str):
                yield url, "official organizer SESSIONS ticket URL", True

    for js in doc.select("script[type='application/ld+json']")[:12]:
        try:
            yield from _offer_links(json.loads(js.string or ""))
        except (ValueError, RecursionError):
            pass
    # In a vetted public Telegram channel, only post-owned text links or exact
    # public post permalinks, never comments, member or author profile URLs.
    if seed["adapter"] == "telegram_public":
        if not doc.select_one(".tgme_channel_info, .tgme_widget_message"):
            raise ValueError("public Telegram channel layout not found")
        scope = doc.select(".tgme_widget_message[data-post]")[-20:]
        for post in scope:
            post_href = post.get("data-post", "")
            if re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{3,63}/[1-9]\d*", post_href):
                yield "https://t.me/" + post_href, "public organizer-channel post permalink", False
            for a in post.select(".tgme_widget_message_text a[href]")[:12]:
                yield a["href"], "link in public organizer-channel post", False
        return
    for a in doc.select("a[href]")[:1500]:
        text = " ".join(a.get_text(" ", strip=True).lower().split())
        declared_event = bool(re.search(r"\b(?:entrades|inscripci[oó]|registro|tickets?|reserve|reserva|event page)\b", text))
        yield a["href"], "public page crosslink", declared_event


def check_page(doc):
    head = doc.select_one("title")
    label = head.get_text(" ", strip=True).lower() if head else ""
    refresh = doc.select_one('meta[http-equiv="refresh" i]')
    if (any(s in label for s in GENERIC)
            or (refresh and re.search(r"captcha|challenge", refresh.get("content", ""), re.I))
            or doc.select_one("form#challenge-form, #cf-challenge-running, input[name='cf-turnstile-response']")):
        raise Restricted("public page delivered an access challenge")


ACCESS_MODES = {
    "invitation_after_review", "application_review", "members_only",
    "paid_membership", "eligibility_review", "registration_only",
}
ACCESS_SCOPES = {"community", "cohort", "event"}
ACCESS_STATUSES = {"route_published", "edition_closed", "no_active_call_verified", "availability_unknown"}
ACCESS_LANES = {"founders", "policy", "public_thought", "civic_tech"}


def normalize_access(seed):
    a = seed.get("access")
    if a is None:
        return None
    if not isinstance(a, dict) or a.get("mode") not in ACCESS_MODES or a.get("scope") not in ACCESS_SCOPES \
            or a.get("status") not in ACCESS_STATUSES or a.get("lane") not in ACCESS_LANES:
        raise ValueError("invalid scope, mode, status or lane for access evidence")
    if not norm_secure("", a.get("evidence_url")) or a["evidence_url"] != seed["url"]:
        raise ValueError("access evidence must be the exact public seed URL")
    terms = a.get("rule_markers")
    if not isinstance(terms, list) or not 1 <= len(terms) <= 6 or not all(isinstance(s, str) and 5 <= len(s) <= 100 for s in terms):
        raise ValueError("missing bounded access-rule evidence markers")
    try:
        date.fromisoformat(a["checked_on"])
        if a.get("deadline"):
            date.fromisoformat(a["deadline"])
    except (ValueError, KeyError) as err:
        raise ValueError("invalid dated access evidence") from err
    return {k: v for k, v in a.items() if k != "rule_markers"}


def fold_text(text):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD", text.casefold())
                           if not unicodedata.combining(c)).split())


def access_result(seed, doc):
    """Match curated evidence in organizer content; no rule inference or reusing it for an event."""
    a = normalize_access(seed)
    if a is None:
        return None
    for node in doc.select("script, style, form, nav, footer, [aria-hidden=true]"):
        node.extract()
    body = fold_text(doc.get_text(" ", strip=True))
    present = all(fold_text(term) in body for term in seed["access"]["rule_markers"])
    return {**a, "verification_state": "published_rule_seen" if present else "published_rule_not_reconfirmed",
            "availability_verified": False}


def fetch_seed(seed):
    if not allows(seed["url"]):
        raise Restricted("robots.txt disallows this page")
    s = BeautifulSoup(get(seed["url"]), "html.parser")
    check_page(s)
    return s


def read_seed(seed, doc=None):
    s = fetch_seed(seed) if doc is None else doc
    results = {}
    canonical_seed = clean_link(seed["url"], seed["url"])
    for href, evidence, is_event in html_links(s, seed):
        item = clean_link(seed["url"], href, declared_event=is_event)
        if item is None or item.url == seed["url"] or (canonical_seed and item.url == canonical_seed.url):
            continue
        value = (item, Observation(seed["id"], seed["url"], evidence, "outbound organizer link"))
        if item.url not in results or evidence.startswith(("organizer JSON-LD", "official organizer SESSIONS")):
            results[item.url] = value
    scored = sorted(results.values(), key=lambda row: (
        {"candidate_event": 0, "candidate_group": 1, "candidate_platform_page": 2}.get(row[0].kind, 3),
        row[0].url,
    ))
    return scored[:40]


def collect(registry):
    approved = {"html_crosslinks", "telegram_public", "access_evidence"}
    seeds = [s for s in registry["sources"] if s["adapter"] in approved]
    seen = set()
    for s in registry["sources"]:
        u = norm_secure("", s["url"])
        if not u or s["id"] in seen or (
            s["adapter"] == "telegram_public" and (
                u.hostname != "t.me" or not re.fullmatch(r"/s/[A-Za-z][A-Za-z0-9_]{3,63}", u.path)
            )
        ) or (s["adapter"] in approved and u.hostname.removeprefix("www.") in {"instagram.com", "whatsapp.com", "tiktok.com", "facebook.com"}):
            raise ValueError("unsafe or duplicate discovery seed")
        if s.get("access") is not None:
            normalize_access(s)
        seen.add(s["id"])

    def run(seed):
        source = {"id": seed["id"], "name": seed["name"], "url": seed["url"],
                  "provenance": seed["provenance"], "adapter": seed["adapter"]}
        a = normalize_access(seed)

        def unavailable_access():
            return {"access": {**a, "verification_state": "public_source_not_rechecked",
                               "availability_verified": False}} if a else {}

        try:
            if a:
                doc = fetch_seed(seed)
                rows = read_seed(seed, doc)
                rule = access_result(seed, doc)
                source = {**source, "access": rule}
                state = "ok" if rows or rule["verification_state"] == "published_rule_seen" else "no_scoped_links"
                return rows, {**source, "state": state, "count": len(rows)}
            rows = read_seed(seed)
            return rows, {**source, "state": "ok" if rows else "no_scoped_links", "count": len(rows)}
        except Restricted as err:
            return [], {**source, **unavailable_access(), "state": "restricted", "count": 0, "reason": str(err)}
        except (OSError, ValueError, UnicodeError) as err:
            return [], {**source, **unavailable_access(), "state": "unavailable", "count": 0, "reason": str(err)[:160]}

    links, sources = {}, []
    with ThreadPoolExecutor(max_workers=4) as executor:
        for rows, source in executor.map(run, seeds):
            sources.append(source)
            for item, observation in rows:
                rec = links.setdefault(item.url, {**asdict(item), "state": "lead_only", "provenance": []})
                if item.kind == "candidate_event":
                    rec["kind"] = item.kind
                rec["provenance"].append(asdict(observation))
    sources += [{**s, "state": "manual_watch", "count": 0} for s in registry["sources"] if s["adapter"] not in approved]
    return {"checked_at": datetime.now(timezone.utc).isoformat(),
            "policy": "No date, ticket, organizer endorsement, venue, or availability verified by link discovery.",
            "sources": sources, "leads": sorted(links.values(), key=lambda l: l["url"]),
            "access_rules": [{"seed_id": s["id"], "name": s["name"], **s["access"]}
                             for s in sources if s.get("access")]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--registry", type=Path, default=DEFAULT)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--selective", action="store_true", help="Only check the selective/public-thought access lane")
    args = parser.parse_args()
    registry = json.loads(args.registry.read_text(encoding="utf-8"))
    if args.selective:
        registry = {"sources": [s for s in registry["sources"] if s.get("access")]}
    result = collect(registry)
    out = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        args.output.write_text(out, encoding="utf-8")
    else:
        print(out, end="")


if __name__ == "__main__":
    main()
