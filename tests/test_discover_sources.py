from datetime import date, timedelta
import json

from bs4 import BeautifulSoup
import pytest

from scripts import discover_sources as ds
from scripts import independent_radar as radar
from scripts import orchestrator
from scripts import recommend
from scripts import refresh_public_feed as feed

TODAY = date(2027, 1, 10)


@pytest.fixture
def taste():
    return recommend.load_taste()


def ev(title, url, day=TODAY + timedelta(days=5), time="19:00", venue="", address=""):
    return radar.Event("Org", title, url, day.isoformat(), time=time, venue=venue, address=address)


def cand(key="example.org", **kw):
    return dict({"key": key, "organizer": "Example", "seed_url": f"https://{key}/agenda/", "origins": ["agent"],
                 "state": "probing", "first_seen": "2027-01-01", "last_probe": "", "ok_days": [],
                 "failures": 0, "events": 0, "relevant": 0, "note": "", "retry_after": "", "row": None}, **kw)


def test_path_regex_covers_event_paths_and_nothing_wider():
    rx = ds.path_regex(["/activitats/xerrada-ia/", "/activitats/debat-geopolitica"])
    assert rx == "/activitats/[^/]+/?"
    assert ds.path_regex(["/ca/events/2027/talk", "/ca/events/a"]) == "/ca/events/(?:[^/]+/){0,1}[^/]+/?"
    assert ds.path_regex(["/a/b/c/d/e", "/x"]) is None


def test_seeds_skip_platforms_and_name_shared_hosts_by_path():
    assert ds.seed_url("https://www.meetup.com/foo/") is None
    assert ds.seed_url("https://www.eventbrite.es/o/123") is None
    u = ds.seed_url("https://luma.com/TechBioBCN?x=1")
    assert ds.candidate_key(u) == "luma.com/techbiobcn"
    u = ds.seed_url("https://ajuntament.barcelona.cat/ccivics/guinardo/category/aula-141/")
    assert ds.candidate_key(u) == "ajuntament.barcelona.cat/ccivics/guinardo"
    assert ds.candidate_key(ds.seed_url("https://www.casaorlandai.cat/cicles/")) == "casaorlandai.cat"


def test_merge_marks_covered_sites_and_keeps_one_candidate_per_site():
    seeds = [("agent", "Ateneu", "https://ateneubcn.cat/tertulies/"),
             ("editorial", "Casa Orlandai", "https://casaorlandai.cat/activitats/x/"),
             ("agent", "Casa Orlandai", "https://casaorlandai.cat/cicles/"),
             ("lead", "", "https://t.me/s/channel/1"),
             ("agent", "Vil·la Urània", "https://ajuntament.barcelona.cat/ccivics/vil.laurania/"),
             ("agent", "Guinardó", "https://ajuntament.barcelona.cat/ccivics/guinardo/")]
    out = ds.merge_seeds({}, seeds, TODAY)
    assert out["ateneubcn.cat"]["state"] == "covered"
    assert out["ajuntament.barcelona.cat/ccivics/vil.laurania"]["state"] == "covered"
    assert out["ajuntament.barcelona.cat/ccivics/guinardo"]["state"] == "probing"
    c = out["casaorlandai.cat"]
    assert c["origins"] == ["agent", "editorial"] and c["seed_url"] == "https://casaorlandai.cat/cicles/"
    assert not any("t.me" in k for k in out)


def test_first_probe_builds_a_narrow_row_and_filters_general_agendas(monkeypatch, taste):
    draft = {"adapter": "jsonld", "url": "https://example.org/agenda/", "event_host": "example.org",
             "event_path": ".*", "fallback_url": "https://example.org/agenda/"}
    monkeypatch.setattr(ds, "detect", lambda url: (draft, url))
    monkeypatch.setattr(ds, "run_row", lambda row, s, e: [
        ev("Conferència: intel·ligència artificial i democràcia", "https://example.org/activitats/ia"),
        ev("Contacontes per a infants", "https://example.org/activitats/contes"),
        ev("Taller de ceràmica", "https://example.org/activitats/ceramica"),
        ev("Sense hora", "https://example.org/activitats/x", time="")])
    c = ds.probe(cand(), set(feed.POLICY), taste, TODAY)
    row = c["row"]
    assert c["state"] == "probing" and c["ok_days"] == [TODAY.isoformat()]
    assert c["events"] == 3 and c["relevant"] == 1
    assert row["id"] == "auto-example-org" and row["event_path"] == "/activitats/[^/]+/?"
    assert "fallback_url" not in row and "barcelona_only" not in row
    assert row["filter"]  # one relevant event in three: only the reader's topics come through
    ds.registry.check_rows([row])


def test_mixed_city_agenda_gets_the_barcelona_filter(monkeypatch, taste):
    draft = {"adapter": "ics", "url": "https://example.org/cal.ics", "event_host": "example.org", "event_path": ".*"}
    monkeypatch.setattr(ds, "detect", lambda url: (draft, url))
    monkeypatch.setattr(ds, "run_row", lambda row, s, e: [
        ev("Seminari de física quàntica", "https://example.org/e/1", address="Diagonal 647, Barcelona"),
        ev("Quantum seminar", "https://example.org/e/2", address="Gran Via 1, Madrid")])
    assert ds.probe(cand(), set(), taste, TODAY)["row"]["barcelona_only"] is True


def test_irrelevant_and_feedless_sites_are_parked_for_a_month(monkeypatch, taste):
    monkeypatch.setattr(ds, "detect", lambda url: (None, url))
    c = ds.probe(cand(), set(), taste, TODAY)
    assert c["state"] == "no_feed" and c["retry_after"] == (TODAY + timedelta(days=30)).isoformat()
    draft = {"adapter": "jsonld", "url": "https://example.org/a/", "event_host": "example.org", "event_path": ".*"}
    monkeypatch.setattr(ds, "detect", lambda url: (draft, url))
    monkeypatch.setattr(ds, "run_row", lambda row, s, e: [ev("Club de punt de creu", "https://example.org/a/b")])
    assert ds.probe(cand(), set(), taste, TODAY)["state"] == "irrelevant"
    assert not ds.due(c, TODAY) and ds.due(c, TODAY + timedelta(days=30))


def test_promotion_needs_three_days_and_validates(taste):
    row = {"id": "auto-example-org", "organizer": "Example", "enabled": True, "adapter": "ics",
           "url": "https://example.org/cal.ics", "event_host": "example.org", "event_path": "/e/[^/]+/?"}
    two = cand(row=row, ok_days=["2027-01-08", "2027-01-09"], relevant=2)
    out = ds.run({"candidates": [two]}, [], None, taste, TODAY, probes=0)
    assert out["sources"] == []
    three = cand(row=row, ok_days=["2027-01-07", "2027-01-08", "2027-01-09"], relevant=2)
    out = ds.run({"candidates": [three]}, [], None, taste, TODAY, probes=0)
    assert [r["id"] for r in out["sources"]] == ["auto-example-org"]
    ds.validate(json.dumps(out).encode())


def test_validate_refuses_untrusted_promotions():
    row = {"id": "crm", "organizer": "X", "adapter": "ics", "url": "https://x.org/c.ics",
           "event_host": "x.org", "event_path": "/e/.+"}
    blob = {"schema_version": 1, "generated_at": "2027-01-10T08:00:00+00:00",
            "sources": [row], "candidates": [cand(state="promoted", row=row)]}
    with pytest.raises(ValueError):
        ds.validate(json.dumps(blob).encode())  # promoted ids must be auto-…
    row = dict(row, id="auto-x-org")
    blob["candidates"] = [cand(state="probing", row=row)]
    blob["sources"] = [row]
    with pytest.raises(ValueError):
        ds.validate(json.dumps(blob).encode())  # only promoted candidates are sources


def test_promoted_source_failing_in_the_collector_is_demoted(taste):
    row = {"id": "auto-example-org", "organizer": "Example", "enabled": True, "adapter": "ics",
           "url": "https://example.org/cal.ics", "event_host": "example.org", "event_path": "/e/[^/]+/?"}
    health = {"sources": {"auto-example-org": {"consecutive_failures": 6, "counts": [0] * 6}}}
    out = ds.run({"candidates": [cand(state="promoted", row=row)]}, [], health, taste, TODAY, probes=0)
    assert out["sources"] == [] and out["candidates"][0]["state"] == "dropped"


def test_luma_events_linked_from_a_site_give_the_calendar(monkeypatch):
    page = BeautifulSoup('<a href="https://lu.ma/abc123x">Talk</a>', "html.parser")
    monkeypatch.setattr(ds, "read_page", lambda url: "x cal-AbCdEfGhIjKl y cal-AbCdEfGhIjKl")
    row = ds.luma_linked_row(page, "https://www.example.org/events")
    assert row["url"] == "https://api.lu.ma/ics/get?entity=calendar&id=cal-AbCdEfGhIjKl"


def test_publisher_joins_only_auto_rows(monkeypatch):
    monkeypatch.setattr(feed, "POLICY", dict(feed.POLICY))
    monkeypatch.setattr(feed, "FETCH_ALLOW", list(feed.FETCH_ALLOW))
    monkeypatch.setattr(feed, "_REGISTRY", list(feed._REGISTRY))
    monkeypatch.setattr(feed, "SOURCES_BY_NAME", dict(feed.SOURCES_BY_NAME))
    rows = [{"id": "auto-example-org", "organizer": "Example", "adapter": "ics", "url": "https://example.org/cal.ics",
             "event_host": "example.org", "event_path": "/e/[^/]+/?"},
            {"id": "sneaky", "organizer": "Sneaky", "adapter": "ics", "url": "https://evil.org/c.ics",
             "event_host": "evil.org", "event_path": "/.*"},
            {"id": "auto-dup", "organizer": "Centre de Recerca Matemàtica", "adapter": "ics",
             "url": "https://dup.org/c.ics", "event_host": "dup.org", "event_path": "/.*"}]
    assert feed.add_registry(rows) == ["auto-example-org"]
    assert feed.event_url("https://example.org/e/talk", "auto-example-org") == "https://example.org/e/talk"
    assert ("example.org", "/cal\\.ics") in feed.FETCH_ALLOW
    assert "sneaky" not in feed.POLICY


def test_discovered_sources_never_open_alerts():
    health = {"sources": {"auto-x": {"consecutive_failures": 9, "counts": [], "status": "unavailable"}}}
    assert orchestrator.alerts(health) == []
