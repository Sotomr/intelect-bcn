from datetime import date, datetime, timedelta, timezone
import json

import pytest

from scripts import exhibitions as x

NOW = datetime(2026, 12, 19, 9, tzinfo=timezone.utc)
TODAY = date(2026, 12, 19)


def row(code, title, venue="MACBA - Museu d'Art Contemporani de Barcelona", start="2026-11-01", end="2027-02-15"):
    return {"codi": str(code), "denominaci": title, "espai": venue,
            "data_inici": start + "T00:00:00.000", "data_fi": end + "T00:00:00.000"}


def test_keeps_main_venues_and_drops_small_permanent_and_duplicate_rows():
    rows = [
        row(1, 'Exposició "Sim, el dibuix i la guerra"'),
        row(1, 'Exposició "Sim, el dibuix i la guerra"', venue="Sala 2"),       # same code, other room
        row(2, "Fotografies del barri", venue="Centre Cívic Sagrada Família"),  # small venue
        row(3, "Col·lecció permanent", start="2010-01-01", end="2030-01-01"),   # permanent
        row(4, "Ja tancada", end="2026-12-01"),
        row(5, "<script>", venue="MNAC"),
    ]
    out = x.rows_to_exhibitions(rows, TODAY)
    assert [(e["title"], e["url"]) for e in out] == [
        ("Sim, el dibuix i la guerra", "https://agenda.cultura.gencat.cat/ca/activitat.html/1")]


def test_outage_keeps_last_list_for_a_week_then_empties():
    fresh = x.build(NOW, lambda url: [row(7, "Ciència i art")], None)
    assert fresh["status"] == "current" and len(fresh["exhibitions"]) == 1

    def down(url):
        raise OSError("timeout")

    held = x.build(NOW + timedelta(days=2), down, fresh)
    assert held["status"] == "last_known" and held["exhibitions"] == fresh["exhibitions"]
    assert held["checked_at"] == fresh["checked_at"]
    gone = x.build(NOW + timedelta(days=9), down, fresh)
    assert gone["exhibitions"] == []


def test_validator_rejects_foreign_links():
    doc = x.build(NOW, lambda url: [row(7, "Ciència i art")], None)
    x.validate(json.loads(json.dumps(doc)))
    doc["exhibitions"][0]["url"] = "https://evil.example/ca/activitat.html/7"
    with pytest.raises(ValueError):
        x.validate(doc)


def test_query_is_bounded_to_barcelona_and_the_next_month():
    q = x.query(TODAY)
    assert "barcelona%2Fbarcelones%2Fbarcelona" in q and "exposicions" in q and "2027-01-18" in q
