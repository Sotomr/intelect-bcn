from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import pytest

from scripts import refresh_public_feed as f

NOW = datetime(2026, 12, 13, 9, tzinfo=timezone.utc)
BASE = {"source":"Ateneu Barcelonès", "title":"Tertúlia de filosofia", "url":"https://ateneubcn.cat/activitats/test-debat/",
        "date":"2026-12-15","time":"19:00","end_time":"20:30","venue":"Ateneu",
        "summary":"should never leave scanner", "evidence":"organizer structured calendar"}
NEXT = {"source":"Deep Dive Lectures", "title":"Philosophy in a bar", "url":"https://luma.com/philosophy-in-a-bar",
        "registration":"https://luma.com/test-lecture?utm=tracking", "date":"2026-12-16","time":"18:00",
        "door_time":"18:00","venue":"","evidence":"official structured event"}


def scan(rows=(), **kw):
    return {"candidates":list(rows), "sources":[{"id":s,"status":status} for s,status in kw.items()]}


def test_public_feed_first_good_and_sanitized():
    out = f.update(scan([BASE, NEXT], ateneu="ok", **{"deep-dive-lectures":"ok"}), None, NOW, 45)
    assert out["status"] == "partial"
    assert out["window"] == {"start":"2026-12-13","end":"2027-01-26"}
    assert len(out["events"]) == 2
    assert "summary" not in out["events"][0]
    assert out["events"][1]["time_kind"] == "doors"
    assert out["events"][1]["venue"] == ""
    assert out["events"][1]["registration_url"] == "https://luma.com/test-lecture"
    assert f.validate(out) is out


def test_upstream_outage_holds_per_source_not_fake_current():
    out = f.update(scan([BASE], ateneu="ok"), None, NOW, 45)
    second = f.update(scan([NEXT], ateneu="unavailable", **{"deep-dive-lectures":"ok"}), out, NOW + timedelta(days=1), 45)
    by_id = {x["source_id"]: x for x in second["events"]}
    assert by_id["ateneu"]["source_status"] == "last_known"
    assert by_id["deep-dive-lectures"]["source_status"] == "current"
    assert next(x for x in second["sources"] if x["id"]=="ateneu")["retained"] == 1


def test_non_authoritative_empty_retains_and_flags_scope_miss():
    out = f.update(scan([BASE], ateneu="ok"), None, NOW, 45)
    second = f.update(scan(ateneu="no_dated_candidates"), out, NOW + timedelta(hours=5), 45)
    assert second["status"] == "unavailable"
    assert second["events"][0]["source_status"] == "last_known"
    assert next(x for x in second["sources"] if x["id"]=="ateneu")["status"] == "scope_miss"


def test_repeated_outages_never_extend_ttl_or_retain_ended_listings():
    later = {**BASE, "date":"2026-12-23"}
    out = f.update(scan([BASE, later], ateneu="ok"), None, NOW, 45)
    retained = f.update(scan(ateneu="unavailable"), out, NOW + timedelta(days=4), 45)
    assert [x["date"] for x in retained["events"]] == ["2026-12-23"]
    expired = f.update(scan(ateneu="unavailable"), retained, NOW + timedelta(days=8), 45)
    assert expired["events"] == []
    assert expired["status"] == "unavailable"


def test_no_false_success_after_first_total_outage():
    with pytest.raises(ValueError,match="no publishable first-run"):
        f.update(scan(ateneu="unavailable"), None, NOW, 45)


def test_dedupe_same_inputs_venue_and_date_when_safely_comparable():
    comparable = {**NEXT, **{x:BASE[x] for x in ("title","date","time","venue")}}
    out = f.update(scan([BASE,BASE,comparable], ateneu="ok", **{"deep-dive-lectures":"ok"}), None,NOW,45)
    assert len(out["events"]) == 1
    assert out["events"][0]["source_id"] == "deep-dive-lectures"
    separate = f.update(scan([BASE,{**comparable,"venue":""}], ateneu="ok", **{"deep-dive-lectures":"ok"}), None,NOW,45)
    assert len(separate["events"]) == 2


@pytest.mark.parametrize("attack", ["http://ateneubcn.cat/activitats/a/", "https://ateneubcn.cat.evil/activitats/a",
  "https://a@ateneubcn.cat/activitats/a", "https://ateneubcn.cat/activitats/x%2fother", "https://ateneubcn.cat/login"])
def test_untrusted_event_urls_are_rejected(attack):
    assert f.event_url(attack,"ateneu") == ""


def test_publisher_rechecks_strict_keys_and_output_paths():
    out = f.update(scan([BASE], ateneu="ok"), None,NOW,45)
    out["events"][0]["title"] = "<disallowed-tag>"
    with pytest.raises(ValueError,match="untrusted"):
        f.validate(out)
    out = f.update(scan([BASE], ateneu="ok"), None,NOW,45)
    out["events"][0]["private_member"] = "DONT-PUBLISH"
    with pytest.raises(ValueError,match="event fields"):
        f.validate(out)


def test_non_allowlisted_fetch_never_checks_robots_or_http():
    with patch.object(f,"robots_allowed") as robots, patch.object(f,"build_opener") as client:
        with pytest.raises(ValueError,match="allowlist"):
            f.fetch_document("https://ateneubcn.cat/private/stuff")
    robots.assert_not_called()
    client.assert_not_called()


def test_robots_deny_never_fetches_page():
    with patch.object(f,"robots_allowed",return_value=False), patch.object(f,"build_opener") as client:
        with pytest.raises(ValueError,match="robots policy"):
            f.fetch_document("https://ateneubcn.cat/programacio/")
    client.assert_not_called()


def test_prior_falls_back_to_public_contents_api_when_raw_cache_404():
    import base64
    import json
    from urllib.error import HTTPError

    old = f.update(scan([BASE], ateneu="ok"), None, NOW, 45)
    miss = HTTPError(f.CONTEXT, 404, "cached miss", {}, None)
    payload = {"path": "current-events.json", "encoding": "base64",
               "content":base64.b64encode(json.dumps(old).encode()).decode()}
    with patch.object(f, "previous_response", side_effect=[miss,json.dumps(payload).encode()]) as get:
        assert f.previous_remote() == old
    assert [row.args[0] for row in get.call_args_list] == [f.CONTEXT, f.CONTENT_API]


def test_prior_assumes_bootstrap_only_when_branch_itself_is_missing():
    from urllib.error import HTTPError

    def missing(url):
        return HTTPError(url,404,"missing",{},None)

    with patch.object(f, "previous_response", side_effect=[missing(f.CONTEXT),missing(f.CONTENT_API),b"{}"]):
        with pytest.raises(ValueError,match="existing feed branch"):
            f.previous_remote()
    with patch.object(f, "previous_response", side_effect=[
            missing(f.CONTEXT),missing(f.CONTENT_API),missing(f.BRANCH_API)]):
        assert f.previous_remote() is None


def test_previous_feed_from_before_a_new_source_still_loads():
    import json
    old = f.update(scan([BASE], ateneu="ok"), None, NOW, 45)
    old["sources"] = [s for s in old["sources"] if s["id"] != "cccb"]
    blob = json.dumps(old).encode()
    with pytest.raises(ValueError, match="schema bounds"):
        f.load_feed_bytes(blob)
    assert f.load_feed_bytes(blob, complete=False)["events"]
    nxt = f.update(scan(ateneu="unavailable"), f.load_feed_bytes(blob, complete=False), NOW + timedelta(days=1), 45)
    assert {s["id"] for s in nxt["sources"]} == set(f.POLICY)


def test_sparse_success_does_not_erase_a_still_future_event():
    later = {**BASE, "date": "2026-12-24"}
    out = f.update(scan([BASE, later], ateneu="ok"), None, NOW, 45)
    second = f.update(scan([later], ateneu="ok"), out, NOW + timedelta(hours=5), 45)
    assert [r["source_status"] for r in second["events"]] == ["last_known", "current"]
    assert next(s for s in second["sources"] if s["id"] == "ateneu")["status"] == "partial"


def test_reconfirmed_single_retimed_slot_does_not_show_old_time():
    out = f.update(scan([BASE], ateneu="ok"), None, NOW, 45)
    changed = {**BASE, "time": "19:30"}
    second = f.update(scan([changed], ateneu="ok"), out, NOW + timedelta(hours=5), 45)
    assert [r["time"] for r in second["events"]] == ["19:30"]


def test_partial_only_records_retained_until_individual_confirmation_expires():
    day = {**BASE, "date": "2026-12-28"}
    out = f.update(scan([day], ateneu="partial"), None, NOW, 45)
    second = f.update(scan(ateneu="unavailable"), out, NOW + timedelta(days=1), 45)
    assert second["events"][0]["source_status"] == "last_known"
    expired = f.update(scan(ateneu="unavailable"), second, NOW + timedelta(days=8), 45)
    assert expired["events"] == []

def test_cccb_reservation_narrow_public_validation_keeps_occurrence_identity():
    base = "https://entrades.cccb.org/muslinkIV/index.jsp"
    official = base + "?codiActiv=545&lang=1&nom_cache=CCCB&property=CCCB"
    sid = "tertulia-atomica"
    assert f.register_url(base+"?lang=1&codiActiv=545&property=CCCB&nom_cache=CCCB", sid) == official
    spanish = official.replace("lang=1", "lang=2")
    assert f.register_url(spanish, sid) == spanish
    for bad in (official+"&redirect=https://example.com", official+"&codiActiv=546",
                official.replace("lang=1", "lang=9"),
                official+"#other", official.replace("545", "abc"),
                official.replace("entrades.cccb.org", "entrades.cccb.org.example.com"),
                official.replace("property=CCCB", "property=OTHER")):
        assert f.register_url(bad, sid) == ""
    assert f.register_url(official, "ateneu") == ""

    row = {**BASE, "source":"CCCB · Tertulia Atómica", "venue":"CCCB",
           "url":"https://www.cccb.org/es/w/actividades/tertulia-atomica"}
    old = f.update(scan([row], **{sid:"ok"}), None, NOW, 45)
    new = f.update(scan([{**row, "registration":spanish}], **{sid:"ok"}), old, NOW, 45)
    assert f.validate(new)["events"][0]["registration_url"] == spanish
    assert old["events"][0]["id"] == new["events"][0]["id"]


def test_robots_most_specific_rule_wins():
    from urllib.robotparser import RobotFileParser
    rp = RobotFileParser()
    rp.parse(["User-agent: *", "Allow: /", "Disallow: /api/"])
    rp = f.longest_match(rp)
    assert not rp.can_fetch("VivereEtCogitareBCN-Radar/1.0", "https://itnig.net/api/events/calendar/")
    assert rp.can_fetch("VivereEtCogitareBCN-Radar/1.0", "https://itnig.net/events/abc/")


def test_slow_robots_keeps_disallow_and_fails_closed():
    from scripts import public_discovery as discovery
    f._robots.cache_clear()
    try:
        with patch.object(f.time, "sleep"), patch.object(discovery, "get", side_effect=[
            TimeoutError(), TimeoutError(), "User-agent: *\nDisallow: /agenda",
        ]) as get:
            assert not f.robots_allowed("https://slow.example/agenda")
            assert [c.kwargs["timeout"] for c in get.call_args_list] == [8, 8, 20]
        with patch.object(f.time, "sleep"), patch.object(discovery, "get", side_effect=TimeoutError()):
            with pytest.raises(discovery.Restricted):
                f.robots_allowed("https://unavailable.example/agenda")
    finally:
        f._robots.cache_clear()
