from datetime import date, datetime, timezone

import pytest

from scripts import recommend

TODAY = date(2027, 1, 10)
NOW = datetime(2027, 1, 10, 9, tzinfo=timezone.utc)


def public(*events):
    return {"events": [dict({"organizer": "Org", "time": "18:30", "time_kind": "start", "venue": "Sala",
                              "registration_url": None, "source_status": "current"}, **e) for e in events]}


def test_profile_taste_loads_and_ranks_research_above_tertulia():
    taste = recommend.load_taste()
    crm = {"title": "Mathematics in the age of AI: AI for mathematics", "organizer": "Centre de Recerca Matemàtica",
           "date": "2027-01-12", "time": "12:00", "venue": ""}
    tertulia = {"title": "Tertúlia El pregó", "organizer": "Ateneu Barcelonès", "date": "2027-01-12",
                "time": "16:00", "venue": ""}
    high, why = recommend.score(crm, taste, TODAY)
    low, _ = recommend.score(tertulia, taste, TODAY)
    assert high > taste["min_score"] > low
    assert {"ca": "IA", "en": "AI"} in why


def test_series_collapse_into_one_pick_and_editorial_duplicates_are_dropped():
    taste = recommend.load_taste()
    feed = public(
        {"title": "Introduction to Hecke Algebras: Session 1", "organizer": "Centre de Recerca Matemàtica",
         "date": "2027-01-12", "url": "https://www.crm.cat/a/"},
        {"title": "Introduction to Hecke Algebras: Session 2", "organizer": "Centre de Recerca Matemàtica",
         "date": "2027-01-14", "url": "https://www.crm.cat/a/"},
        {"title": "Quantum physics and cosmology", "organizer": "Museu", "date": "2027-01-13", "url": "https://museu.example/b"},
    )
    editorial = {"events": [{"title": "Quantum physics and cosmology", "organizer": "Museu", "date": "2027-01-13",
                             "time": "18:30", "url": "https://museu.example/b", "venue": {"name": "Sala"}}]}
    doc = recommend.build(NOW, feed, editorial, taste)
    titles = [p["title"] for p in doc["picks"]]
    assert titles.count("Quantum physics and cosmology") == 1
    hecke = [p for p in doc["picks"] if "Hecke" in p["title"]]
    assert len(hecke) == 1 and hecke[0]["sessions"] == 2 and hecke[0]["date"] == "2027-01-12"
    assert any(p["highlight"] for p in doc["picks"])


def test_validate_rejects_bad_picks():
    doc = recommend.build(NOW, public({"title": "Quantum physics colloquium", "date": "2027-01-12",
                                       "url": "https://icfo.example/q"}), None, recommend.load_taste())
    assert recommend.validate(doc)["picks"]
    doc["picks"][0]["url"] = "javascript:alert(1)"
    with pytest.raises(ValueError):
        recommend.validate(doc)
