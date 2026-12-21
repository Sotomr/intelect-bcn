from copy import deepcopy
from datetime import date

import pytest

from scripts import editorial_feed as f

TODAY = date(2027, 1, 11)
EVENT = {
    "id": "cronopios-2027-01-12-debat-llibertat",
    "date": "2027-01-12", "time": "18:30", "end_time": "20:00",
    "title": "Debate filosófico: la libertad",
    "organizer": "Club Cronopios, Albert Baille",
    "kind": "dialogo", "topic": "Filosofía",
    "venue": {"name": "Club Cronopios", "address": "Carrer de Ferlandina, 16", "area": "Raval",
              "lat": 41.38254, "lng": 2.16679},
    "language": "Castellano", "price": "3 €",
    "summary": "Un doctor en filosofia obre el tema i el públic el discuteix.",
    "url": "https://www.atrapalo.com/entradas/debate-filosofico_e4947045/",
    "verified_on": "2027-01-11",
}
FEED = {"schema_version": 1, "generated_at": "2027-01-11T07:00:00+00:00", "timezone": "Europe/Madrid",
        "window": {"start": "2027-01-11", "end": "2027-02-10"}, "events": [EVENT]}


def test_valid_feed_passes():
    assert f.validate(deepcopy(FEED), today=TODAY)


@pytest.mark.parametrize("field,value", [
    ("time", ""), ("time", "7pm"), ("url", "http://example.org/e"), ("kind", "concierto"),
    ("title", "<b>Debate</b>"), ("date", "2027-03-30"), ("end_time", "17:00"),
    ("title", "Debate  doble espacio"),
])
def test_bad_event_fields_are_rejected(field, value):
    feed = deepcopy(FEED)
    feed["events"][0][field] = value
    with pytest.raises(ValueError):
        f.validate(feed, today=TODAY)


def test_coordinates_outside_barcelona_rejected_but_null_allowed():
    feed = deepcopy(FEED)
    feed["events"][0]["venue"].update(lat=40.4, lng=-3.7)
    with pytest.raises(ValueError, match="outside Barcelona"):
        f.validate(feed, today=TODAY)
    feed["events"][0]["venue"].update(lat=None, lng=None)
    assert f.validate(feed, today=TODAY)


def test_duplicates_rejected():
    feed = deepcopy(FEED)
    feed["events"].append({**EVENT, "id": "other-id"})
    with pytest.raises(ValueError, match="duplicate"):
        f.validate(feed, today=TODAY)


def test_tidy_drops_past_events_and_moves_window():
    feed = deepcopy(FEED)
    feed["events"].append({**EVENT, "id": "old-one-x", "date": "2027-01-05"})
    out = f.tidy(feed, TODAY)
    assert [e["id"] for e in out["events"]] == [EVENT["id"]]
    assert out["window"] == {"start": "2027-01-11", "end": "2027-05-10"}
    assert f.validate(out, today=TODAY)


def test_profile_drops_meetup_reading_clubs_and_art_but_keeps_science_and_film():
    from scripts import editorial_feed as ef
    base = {"kind": "charla", "topic": "Ciencia", "title": "Què és real? Física quàntica",
            "url": "https://guia.barcelona.cat/ca/detall/x"}
    assert not ef.unwanted(base)
    assert not ef.unwanted({**base, "kind": "taller", "title": "Observació amb telescopi per a adults"})
    assert ef.unwanted({**base, "url": "https://www.meetup.com/es-es/socrates-cafe-barcelona/events/1/"})
    assert ef.unwanted({**base, "kind": "lectura"})
    assert ef.unwanted({**base, "topic": "Arte y fotografía"})
    assert not ef.unwanted({**base, "kind": "proyeccion", "topic": "Cine y medios"})
    assert ef.unwanted({**base, "title": "La dona del quimono: presentació del llibre"})


def test_window_may_cover_four_months_but_not_more():
    feed = deepcopy(FEED)
    feed["window"]["end"] = "2027-05-10"
    f.validate(feed, today=TODAY)
    feed["window"]["end"] = "2027-05-12"
    with pytest.raises(ValueError):
        f.validate(feed, today=TODAY)
