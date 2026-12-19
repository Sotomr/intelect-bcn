from datetime import date, datetime, timedelta, timezone
import json
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from bs4 import BeautifulSoup
import pytest

from scripts import generic_sources as g
from scripts import independent_radar as radar
from scripts import orchestrator as o
from scripts import refresh_public_feed as f
from scripts import source_registry as reg

START, END = date(2026, 12, 19), date(2027, 2, 1)
NOW = datetime(2026, 12, 19, 9, tzinfo=timezone.utc)

ROW = {"id": "test-tribe", "organizer": "Test Org", "adapter": "tribe_api",
       "url": "https://org.example/wp-json/tribe/events/v1/events",
       "event_host": "org.example", "event_path": r"/event/[a-z0-9-]+/?"}


def http_error(code):
    return HTTPError("https://x.example/", code, "err", {}, None)


# ── retries ────────────────────────────────────────────────────────────────

def test_transient_errors_are_retried_permanent_ones_are_not():
    calls = []

    def flaky(url, **kw):
        calls.append(url)
        if len(calls) < 3:
            raise URLError("reset")
        return "ok"

    assert o.retrying(flaky, sleep=lambda s: None)("https://a/") == "ok"
    assert len(calls) == 3

    calls.clear()

    def gone(url, **kw):
        calls.append(url)
        raise http_error(404)

    with pytest.raises(HTTPError):
        o.retrying(gone, sleep=lambda s: None)("https://a/")
    assert len(calls) == 1
    assert o.transient(http_error(503)) and o.transient(http_error(429)) and not o.transient(http_error(403))


def test_one_broken_source_never_stops_the_others():
    def boom():
        raise ValueError("layout changed")

    jobs = {"ok": ("https://a/", lambda: [radar.make("A", "Debat", "https://a/e", START, time="19:00")]),
            "broken": ("https://b/", boom)}
    with patch.object(radar, "builtin_jobs", lambda s, e: dict(jobs)), patch.object(radar, "WATCH", {}):
        raw = o.collect(START, END, registry=[])
    status = {s["id"]: s for s in raw["sources"]}
    assert status["ok"]["status"] == "ok" and status["ok"]["count"] == 1
    assert status["broken"]["status"] == "unavailable" and "layout changed" in status["broken"]["note"]
    assert len(raw["candidates"]) == 1


# ── generic adapters ───────────────────────────────────────────────────────

def test_tribe_adapter_filters_and_paginates():
    pages = {
        1: {"total_pages": 2, "events": [
            {"title": "Conferència: <b>filosofia</b>", "url": "https://org.example/event/filo/",
             "start_date": "2027-01-10 19:00:00", "end_date": "2027-01-10 20:30:00",
             "venue": {"venue": "Sala Gran", "city": "Barcelona"}},
            {"title": "Taller infantil", "url": "https://org.example/event/kids/",
             "start_date": "2027-01-11 11:00:00", "end_date": "2027-01-11 12:00:00"},
        ]},
        2: {"total_pages": 2, "events": [
            {"title": "Debat obert", "url": "https://evil.example/event/x/",
             "start_date": "2027-01-12 18:00:00", "end_date": "2027-01-12 19:00:00"},
        ]},
    }

    def read(url, **kw):
        return pages[int(url.rsplit("page=", 1)[1])]

    with patch.object(radar, "read", read):
        out = g.run({**ROW, "exclude": "infantil"}, START, END)
    assert [(e.title, e.time, e.end_time, e.venue) for e in out] == [("Conferència: filosofia", "19:00", "20:30", "Sala Gran")]


ICS = b"""BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:1
SUMMARY:Xerrada sobre IA
DTSTART;TZID=Europe/Madrid:20270115T190000
DTEND;TZID=Europe/Madrid:20270115T203000
LOCATION:Biblioteca, Barcelona
DESCRIPTION:Mes info https://org.example/event/ia-xerrada
END:VEVENT
BEGIN:VEVENT
UID:2
SUMMARY:Tot el dia
DTSTART;VALUE=DATE:20270116
END:VEVENT
END:VCALENDAR
"""


def test_ics_adapter_takes_link_from_description_and_skips_all_day():
    with patch.object(radar, "read", lambda url, **kw: ICS):
        events, status, _ = g.run({**ROW, "adapter": "ics", "url": "https://org.example/feed.ics"}, START, END)
    assert status == "ok"
    assert [(e.title, e.date, e.time, e.end_time, e.url) for e in events] == [
        ("Xerrada sobre IA", "2027-01-15", "19:00", "20:30", "https://org.example/event/ia-xerrada")]


def test_jsonld_detail_adapter_reads_each_event_page():
    listing = BeautifulSoup('<a href="/event/a/">A</a><a href="/event/b/">B</a><a href="/about/">x</a>', "html.parser")
    detail = '''<script type="application/ld+json">{"@type":"Event","name":"Seminari %s",
      "startDate":"2027-01-20T18:30:00+01:00","location":{"name":"Aula 1"}}</script>'''

    def read(url, **kw):
        if url.endswith("/event/b/"):
            raise http_error(500)
        return listing if "list" in url else BeautifulSoup(detail % url[-2], "html.parser")

    row = {**ROW, "adapter": "jsonld_detail", "url": "https://org.example/list/", "detail_link_regex": "/event/"}
    with patch.object(radar, "read", read):
        events, status, note = g.run(row, START, END)
    assert status == "partial" and note.startswith("1/2")
    assert [(e.title, e.url, e.time, e.venue) for e in events] == [
        ("Seminari a", "https://org.example/event/a/", "18:30", "Aula 1")]


def test_json_api_adapter_maps_fields():
    payload = {"result": {"records": [
        {"name": "Presentació del llibre", "start_date": "2027-01-09T19:00:00", "id": 42, "place": "Barcelona"},
        {"name": "Concert", "start_date": "2027-01-09T21:00:00", "id": 43, "place": "Barcelona"},
    ]}}
    row = {**ROW, "adapter": "json_api", "url": "https://org.example/api", "items": "result.records",
           "fields": {"title": "name", "start": "start_date", "place": "place"},
           "url_template": "https://org.example/event/{id}", "event_path": r"/event/\d+",
           "filter": "presentacio|debat", "barcelona_only": True}
    with patch.object(radar, "read", lambda url, **kw: payload):
        out = g.run(row, START, END)
    assert [(e.title, e.url, e.time) for e in out] == [("Presentació del llibre", "https://org.example/event/42", "19:00")]


def test_registry_rejects_duplicates_and_unknown_adapters(tmp_path):
    path = tmp_path / "s.json"
    path.write_text(json.dumps({"sources": [ROW, {**ROW, "organizer": "Other"}]}))
    with pytest.raises(ValueError, match="duplicate"):
        reg.load_registry(path)
    path.write_text(json.dumps({"sources": [{**ROW, "adapter": "magic"}]}))
    with pytest.raises(ValueError, match="adapter"):
        reg.load_registry(path)
    path.write_text(json.dumps({"sources": [{**ROW, "enabled": False}]}))
    assert reg.load_registry(path) == []


def test_every_registry_source_is_in_the_public_policy():
    for row in reg.load_registry():
        if row["id"] in f.DISABLED:
            assert row["id"] not in f.POLICY
            continue
        assert f.POLICY[row["id"]][0] == row["organizer"]
        assert f.SOURCES_BY_NAME[row["organizer"]] == row["id"]


# ── link checks ────────────────────────────────────────────────────────────

def test_links_are_rechecked_daily_and_unknown_keeps_last_answer():
    fresh = (NOW - timedelta(hours=2)).isoformat()
    old = (NOW - timedelta(days=2)).isoformat()
    known = {"https://a/1": {"status": "ok", "checked_at": fresh},
             "https://a/2": {"status": "ok", "checked_at": old},
             "https://a/3": {"status": "ok", "checked_at": old}}
    probed = []

    def prober(url, allows):
        probed.append(url)
        return {"https://a/2": "gone", "https://a/3": "unknown", "https://a/4": "ok"}[url]

    out = o.check_links(["https://a/1", "https://a/2", "https://a/3", "https://a/4"], known, NOW,
                        lambda u: True, prober=prober)
    assert sorted(probed) == ["https://a/2", "https://a/3", "https://a/4"]
    assert out["https://a/2"]["status"] == "gone"
    assert out["https://a/3"] == known["https://a/3"]
    assert o.dead_links(out) == {"https://a/2"}


def test_dead_links_are_removed_from_current_and_retained_events():
    base = {"source": "Ateneu Barcelonès", "title": "Tertúlia", "url": "https://ateneubcn.cat/activitats/a/",
            "date": "2026-12-22", "time": "19:00", "venue": "Ateneu", "evidence": "test"}
    other = {**base, "title": "Debat", "url": "https://ateneubcn.cat/activitats/b/"}
    scan = {"candidates": [base, other], "sources": [{"id": "ateneu", "status": "ok"}]}
    first = f.update(scan, None, NOW, 45)
    assert len(first["events"]) == 2
    dead = {"https://ateneubcn.cat/activitats/a/"}
    assert [e["title"] for e in f.update(scan, None, NOW, 45, dead=dead)["events"]] == ["Debat"]
    outage = {"candidates": [], "sources": [{"id": "ateneu", "status": "unavailable"}]}
    later = f.update(outage, first, NOW + timedelta(hours=6), 45, dead=dead)
    assert [(e["title"], e["source_status"]) for e in later["events"]] == [("Debat", "last_known")]


# ── health ─────────────────────────────────────────────────────────────────

def feed_with(status, count):
    return {"events": [], "sources": [{"id": "ateneu", "organizer": "Ateneu Barcelonès", "status": status,
                                        "checked_at": NOW.isoformat(), "count": count, "retained": 0}]}


def test_health_counts_failures_and_alerts_on_silent_drops():
    raw = {"sources": [{"id": "ateneu", "note": "HTTPError: 503"}]}
    h = o.empty_health()
    for _ in range(5):
        h = o.update_health(h, feed_with("ok", 6), raw, {}, NOW)
    assert o.alerts(h) == []
    h = o.update_health(h, feed_with("scope_miss", 0), raw, {}, NOW)
    assert "0" in o.alerts(h)[0][1]
    for _ in range(3):
        h = o.update_health(h, feed_with("unavailable", 0), raw, {}, NOW)
    assert h["sources"]["ateneu"]["consecutive_failures"] == 3
    assert "falla 3" in o.alerts(h)[0][1]
    assert "Fonts a revisar" in o.report(h)
    assert len(h["daily"]) == 1
    h = o.update_health(h, feed_with("ok", 2), raw, {}, NOW)
    assert h["sources"]["ateneu"]["consecutive_failures"] == 0


def test_health_file_round_trips_through_the_publisher_validator():
    raw = {"sources": [{"id": "ateneu", "note": ""}]}
    h = o.update_health(o.empty_health(), feed_with("ok", 1), raw,
                        {"https://ateneubcn.cat/activitats/a/": {"status": "ok", "checked_at": NOW.isoformat()}}, NOW)
    assert f.validate_health(json.dumps(h).encode())["sources"]["ateneu"]["last_count"] == 1
    assert o.load_health(b"not json") == o.empty_health()


def test_profile_hides_unwanted_topics_everywhere():
    assert f.unwanted("Club de lectura - «El rey en la sombra», de Maaza Mengiste")
    assert f.unwanted("'El retrato de Dorian Grey', d’Oscar Wilde [AB Llibre Fòrum]")
    assert f.unwanted("La cultura de l’extrema primor: salut, pressió estètica i nous fàrmacs")
    assert not f.unwanted("L’extrema dreta actual. Normalització i estigma")
    assert not f.unwanted("Mathematics in the age of AI: AI for mathematics")
    assert not f.unwanted("Energia nuclear i transició energètica")
    assert "socrates-cafe-meetup" not in f.POLICY


def test_previous_feed_with_a_retired_source_still_loads():
    retired = {"id": "socrates-cafe-meetup", "organizer": "x", "url": "https://x", "status": "ok",
               "checked_at": "", "last_success_at": "", "retained": 0, "count": 0}
    base = {"source": "Ateneu Barcelonès", "title": "Debat", "url": "https://ateneubcn.cat/activitats/a/",
            "date": "2026-12-22", "time": "19:00", "venue": "Ateneu", "evidence": "t"}
    out = f.update({"candidates": [base], "sources": [{"id": "ateneu", "status": "ok"}]}, None, NOW, 45)
    out["sources"].append({**retired, "checked_at": out["checked_at"]})
    loaded = f.load_feed_bytes(json.dumps(out).encode(), complete=False)
    assert [s["id"] for s in loaded["sources"]].count("socrates-cafe-meetup") == 0
