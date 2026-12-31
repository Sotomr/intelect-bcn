from datetime import date
import unittest
from unittest.mock import patch

from bs4 import BeautifulSoup
try:
    from scripts import independent_radar as r
except ModuleNotFoundError:
    import independent_radar as r


def soup(x):
    return BeautifulSoup(x, "html.parser")


class TestIndependentRadar(unittest.TestCase):
    def setUp(self):
        self.start, self.end = date(2026, 12, 13), date(2027, 1, 31)

    def test_ateneu_scope_and_local_hours(self):
        doc = soup('''<a href="/activitats/article/">Old page</a>
        <a href="./activitats/club/?tracking=1">
          <p class="data">Dimarts 15 de desembre de 2026 - 18:30 h - 20:00 h</p>
          <h4 class="title">Nits de Pàgines</h4>
          <p class="location">Sala Montserrat Roig</p>
        </a>''')
        [e] = r.cards_ateneu(doc, "https://ateneubcn.cat/", self.start, self.end)
        self.assertEqual((e.date, e.time, e.end_time, e.venue), ("2026-12-15","18:30","20:00","Sala Montserrat Roig"))
        self.assertFalse("tracking" in e.url)

    def test_timezone_date_and_dst(self):
        self.assertEqual(r.iso_local("2026-12-19"), (date(2026, 12, 19), ""))
        self.assertEqual(r.iso_local("2026-12-19T10:00:00Z"), (date(2026, 12, 19), "11:00"))
        self.assertEqual(r.iso_local("2027-07-19T09:00:00Z"), (date(2027, 7, 19), "11:00"))
        self.assertEqual(r.named_date("32 de gener de 2027"), None)
        self.assertEqual(r.labelled_hours("Horari: 19h a 20:30h"), ["19:00", "20:30"])

    def test_ld_cancellation_omits_row_and_article_dates(self):
        doc = soup('''<script type="application/ld+json">{"@graph":[
          {"@type":"Article","name":"wrong","datePublished":"2026-12-15"},
          {"@type":"Event","name":"Cancelled","startDate":"2026-12-15","eventStatus":"https://schema.org/EventCancelled"},
          {"@type":"Event","name":"Valid","startDate":"2026-12-17","offers":{"price":0,"priceCurrency":"EUR"}}
        ]}</script>''')
        [e] = r.ld_events(doc, "https://cancarol.cat/events/example/", "Can Carol")
        self.assertEqual((e.title, e.price, e.date, e.time), ("Valid","0 EUR","2026-12-17",""))

    def test_cccb_session_names_match_date_not_dom_order(self):
        doc = soup('''<div class="subhero-card-text"><span>19 diciembre 2026 - 8 mayo 2027</span></div>
        <a href="https://entrades.cccb.org/muslinkIV/index.jsp">General tickets</a>
        <a href="https://entrades.cccb.org/muslinkIV/index.jsp?codiActiv=545&amp;lang=1&amp;nom_cache=CCCB&amp;property=CCCB">Reservar</a>
        <div class="mp-user-content"><ul><li>16 de enero: ¿Quién explica el futuro?</li>
        <li>19 de diciembre: El cuerpo irradiado.</li></ul></div>
        <ul><li><p class="mp-listitem-title">19 diciembre</p><p class="mp-listitem-description">11:00 - 13:00 h</p></li>
        <li><p class="mp-listitem-title">16 enero</p><p class="mp-listitem-description">12:00 - 14:00 h</p></li>
        <li><p class="mp-listitem-title">17 febrero</p><p class="mp-listitem-description">11:00 - 12:00 h</p></li></ul>''')
        records = r.cccb_sessions(doc, "https://www.cccb.org/ca/w/activitats/a", self.start, self.end)
        self.assertEqual({e.registration for e in records}, {
            "https://entrades.cccb.org/muslinkIV/index.jsp?codiActiv=545&lang=1&nom_cache=CCCB&property=CCCB"
        })
        self.assertEqual([(x.title, x.date, x.time) for x in records], [
            ("El cuerpo irradiado", "2026-12-19", "11:00"), ("¿Quién explica el futuro?", "2027-01-16", "12:00")])

    def test_ub_requires_barcelona_and_explicit_day(self):
        doc = soup('''<article class="et_pb_post"><h2 class="entry-title">
        <a href="/salut/">Salut (Cafès Científics UB)</a></h2>
        <div class="post-content-inner"><p>Barcelona | 13/01/2027 | Llibreria Altaïr (Gran Via, 616) | Detall.</p></div></article>''')
        [e] = r.cards_ub(doc, "https://lanitdelarecerca.cat/", self.start, self.end)
        self.assertEqual((e.date, e.time, e.venue, e.address), ("2027-01-13", "", "Llibreria Altaïr", "Gran Via, 616"))

    def test_canodrom_filters_range_and_uses_machine_time(self):
        doc = soup('''<a class="card__list" href="/assemblies/club/meetings/1"><time datetime="2027-01-18T18:00:00+01:00"></time>
        <div class="card__list-title">Club de lectura</div></a>
        <a class="card__list" href="/assemblies/club/meetings/2"><time datetime="2027-01-18T18:00:00+01:00"><div class="card__calendar-separator">-</div></time>
        <div class="card__list-title">Taller de lectura de tot el trimestre</div></a>''')
        [e] = r.cards_canodrom(doc, "https://comunitat.canodrom.barcelona/", self.start, self.end)
        self.assertEqual((e.date, e.time), ("2027-01-18", "18:00"))

    def test_source_error_and_zero_and_manual_stay_distinct(self):
        def parser(*a):
            return []
        def read(url, **kw):
            if "a.invalid" in url:
                raise TimeoutError("timeout")
            return soup("")
        with patch.object(r, "read", read), patch.object(r, "TRIBE", {}), patch.object(r, "SOURCES", {
          "broken": ("https://a.invalid/", parser),
          "works": ("https://b.invalid/", parser),
        }), patch.object(r, "WATCH", {"social": "https://example.com/"}):
            result = r.collect(self.start, self.end)
        source = {s["id"]: s["status"] for s in result["sources"]}
        self.assertEqual(source["broken"], "unavailable")
        self.assertEqual(source["works"], "no_dated_candidates")
        self.assertEqual(source["social"], "manual_watch")


if __name__ == "__main__":
    unittest.main()



class IndependentSourceCoverage(unittest.TestCase):
    def setUp(self):
        self.start, self.end = date(2026, 12, 13), date(2027, 1, 31)

    def test_begudes_can_read_real_literal_structure_without_fabricating_talk_time(self):
        doc = soup('''<script>
const SESSIONS = [
  { data: "2026-12-17", portes: "18:30", titol: "Què en sabem d’allò?", ponent: "Ana", local: "Cafè", exhaurit: true,
    entrades: "https://ticketing.cat/begudes-amb-classe-begudes-amb-classe/exemple" },
  { data: "2026-12-18", titol: "No publicada", portes: "18:00" },
  { data: "2026-12-19", titol: "Other organizer",
    entrades: "https://ticketing.cat/una-altra-organitzacio/fake" },
];
              </script>''')
        [e] = r.cards_begudes(doc,"https://begudesambclasse.cat/",self.start,self.end)
        self.assertEqual((e.date,e.time,e.door_time,e.speakers,e.ticket_status),
                         ("2026-12-17","","18:30","Ana","SoldOut"))

    def test_begudes_stays_fail_closed_for_executable_literal(self):
        doc = soup('<script>const SESSIONS = [{ data: getTime(), titol: "Unclear" }\n];</script>')
        with self.assertRaises(ValueError):
            r.cards_begudes(doc,"https://begudesambclasse.cat/",self.start,self.end)

    def test_deep_dive_recognizes_doors_speakers_and_tba(self):
        doc = soup('''<script type="application/ld+json">{"@graph":[
        {"@type":"Event","name":"Brain","startDate":"2027-01-13T18:30:00+01:00",
         "endDate":"2027-01-13T20:00:00+01:00","doorTime":"2027-01-13T18:30:00+01:00",
         "inLanguage":"en","performer":{"name":"Dr Jan"},"url":"/speaker",
         "location":{"name":"Venue to be announced, Barcelona","address":{"addressLocality":"Barcelona"}},
         "offers":{"url":"https://luma.com/brain/","price":19.48,"priceCurrency":"EUR"}}
        ]}</script>''')
        [e] = r.cards_deep_dive(doc,"https://www.deepdive-lectures.com/",self.start,self.end)
        self.assertEqual((e.date,e.venue,e.time,e.door_time,e.speakers,e.language,e.price),
                         ("2027-01-13","","18:30","18:30","Dr Jan","en","19.48 EUR"))

    def test_aep_accepts_only_scoped_upcoming_cards(self):
        doc = soup('''<div class="tribe-events-calendar-list">
        <time datetime="2026-12-13">Date picker, not event</time>
        <article class="tribe-events-calendar-list__event">
          <time class="tribe-events-calendar-list__event-datetime" datetime="2026-12-15">
            15 de desembre, 19:00 - 21:00</time>
          <a class="tribe-events-calendar-list__event-title-link" href="/activitat/debat/">
            Debat sobre pensament crític</a>
          <span class="tribe-events-calendar-list__event-venue-title">Sala Xirgu</span>
        </article>
        <article class="tribe-events-calendar-latest-past__event">Archived material</article></div>''')
        [e] = r.cards_tribe_aep(doc,"https://ateneuenciclopedicpopular.org/activitats/llista/",self.start,self.end)
        self.assertEqual((e.date,e.time,e.end_time,e.venue),("2026-12-15","19:00","21:00","Sala Xirgu"))


class TestNewSources(unittest.TestCase):
    def setUp(self):
        self.start, self.end = date(2026, 12, 13), date(2027, 1, 31)

    def test_cccb_calendar_keeps_talks_and_skips_courses_and_cinema(self):
        doc = soup('''<h2>Gener 2027</h2>
        <div class="agenda-card-row"><span class="agenda-card-date-num">14</span>
          <a href="https://www.cccb.org/ca/w/activitats/haraway" title="Donna Haraway i Helen Torres">
            <span class="agenda-card-pretitle">Debats</span></a>
          <a href="https://www.cccb.org/ca/w/activitats/odissea" title="L'Odissea">
            <span class="agenda-card-pretitle">Cursos i tallers Institut d'Humanitats</span></a>
          <a href="https://www.cccb.org/ca/w/activitats/circ" title="Anem al circ!">
            <span class="agenda-card-pretitle">Audiovisuals Xcèntric</span></a>
        </div>
        <h2>Febrer 2027</h2>
        <div class="agenda-card-row"><span class="agenda-card-date-num">02</span>
          <a href="https://www.cccb.org/ca/w/activitats/later" title="Out of window">
            <span class="agenda-card-pretitle">Debats</span></a></div>''')
        rows = r.cccb_calendar(doc, "https://www.cccb.org/ca/calendari", self.start, self.end)
        self.assertEqual([(d.isoformat(), t) for d, t, _ in rows], [("2027-01-14", "Donna Haraway i Helen Torres")])

    def test_cccb_session_matches_exact_day_including_year(self):
        doc = soup('<p>Data i horari</p><p>17 de desembre 18:30 - 20:00 h</p><p>14 de gener 2027 19:00 - 20:30</p><p>Preus 4 €</p>')
        self.assertEqual(r.cccb_session(doc, date(2027, 1, 14)), ("19:00", "20:30"))
        self.assertEqual(r.cccb_session(doc, date(2027, 1, 15)), ("", ""))

    def test_ub_detail_hour_and_title_suffix(self):
        listing = soup('''<article class="et_pb_post"><h2 class="entry-title">
          <a href="https://lanitdelarecerca.cat/primor/">La cultura de la primor (Cafès Científics UB)</a></h2>
          <div class="post-content-inner"><p>Barcelona | 13/01/2027 | Llibreria Altaïr (Gran Via, 616) | Experts.</p></div></article>''')
        detail = soup("<p>Data i hora : 13/01/2027 a les 18:30 h Lloc : Llibreria Altaïr</p>")
        with patch.object(r, "read", side_effect=[listing, detail]), patch.object(r, "sleep"):
            [e], status, _ = r.from_cafes_ub(self.start, self.end)
        self.assertEqual((e.title, e.time, e.venue, status), ("La cultura de la primor", "18:30", "Llibreria Altaïr", "ok"))


def test_itnig_calendar_filters_expired_cancelled_and_out_of_town():
    from icalendar import Calendar
    data = "\r\n".join(("BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//EN",
        "BEGIN:VEVENT", "UID:a", "DTSTART:20261218T160000Z", "DTEND:20261218T180000Z",
        "SUMMARY:Debat amb DeepMind", "LOCATION:Itnig Café\\, Barcelona",
        "URL:https://itnig.net/events/63074dc0-dc7b-42c8-9649-604d1fca72f3/",
        "END:VEVENT", "BEGIN:VEVENT", "UID:b", "DTSTART:20261218T180000Z",
        "SUMMARY:Cancelled event", "STATUS:CANCELLED", "LOCATION:Itnig Café",
        "URL:https://itnig.net/events/ev_2/", "END:VEVENT",
        "BEGIN:VEVENT", "UID:c", "DTSTART:20261218T180000Z", "SUMMARY:Another city",
        "LOCATION:Sevilla", "URL:https://itnig.net/events/ev_3/", "END:VEVENT",
        "BEGIN:VEVENT", "UID:d", "DTSTART:20261212T180000Z", "SUMMARY:Past event",
        "LOCATION:Itnig Café", "URL:https://itnig.net/events/ev_4/", "END:VEVENT",
        "END:VCALENDAR", ""))
    rows, state, _ = r.itnig_calendar(Calendar.from_ical(data.encode()), date(2026, 12, 13), date(2027, 1, 31))
    assert state == "ok"
    assert [(e.title, e.time, e.end_time) for e in rows] == [("Debat amb DeepMind", "17:00", "19:00")]


def test_icrea_requires_matching_agenda_date_and_local_venue():
    url = "https://www.icrea.cat/test-colloquium/"
    home = soup('<div class="col-text"><div class="date">26 Jan 2027</div>'
                '<a href="/test-colloquium/"><h2>Explainable AI in physics</h2></a></div>')
    d = date(2027, 1, 26)
    assert r.icrea_links(home, d, d) == {url: (d, "Explainable AI in physics")}
    page = soup('<div class="page-when"><p>Tuesday, 26 January 2027, 18:00h</p></div>'
                '<div class="page-where-map"><p>FCRI, Barcelona</p></div>')
    assert r.icrea_detail(page, url, d, "Explainable AI in physics").time == "18:00"
    assert r.icrea_detail(page, url, date(2027, 1, 27), "Mismatched date") is None


def test_crm_grid_ignores_breaks_and_never_guesses_multiday_times():
    url = "https://www.crm.cat/mathematics-course/"
    home = soup('<div class="element-wrapper"><div class="top-content">'
                '<a href="/mathematics-course/">Mathematics in AI</a>'
                '<div class="date">From December 17, 2026 to December 22, 2026</div></div></div>')
    start, end = date(2026, 12, 18), date(2026, 12, 25)
    a, b, title = r.crm_links(home, start, end)[url]
    page = soup('<section id="schedule"><div class="crm-v3-day"><h3>Monday 21 December</h3>'
                '<div class="crm-v3-slot is-break"><span class="crm-v3-time">11:00</span>'
                '<div class="crm-v3-session"><strong>Break</strong></div></div>'
                '<div class="crm-v3-slot"><span class="crm-v3-time">12:00–13:30</span>'
                '<div class="crm-v3-session"><strong>Generative modelling</strong></div></div>'
                '</div></section>')
    [e] = r.crm_grid(page, url, a, b, title, start, end)
    assert (e.date, e.time, e.end_time, e.title) == (
        "2026-12-21", "12:00", "13:30", "Mathematics in AI: Generative modelling")
    assert r.crm_grid(soup("<h2>All week workshop</h2>"), url, a, b, title, start, end) == []


def test_urania_requires_an_individual_public_science_date_and_explicit_hour():
    card = ('<div class="row-fluid border2"><h2>'
            '<a href="/ccivics/vil.laurania/p/72368/mirant-el-cel">Xerrada: Radioastronomia</a></h2>'
            '<p class="notice"><strong><i class="icon-time"></i> De 18 a 19.30 h<br>'
            '<i class="icon-calendar"></i> 13/01/2027<br>Entrada gratuïta</strong></p></div>')
    a, b = date(2027, 1, 1), date(2027, 1, 31)
    [e] = r.urania_cards(soup(card), r.URANIA_AGENDA, a, b)
    assert (e.date, e.time, e.end_time) == ("2027-01-13", "18:00", "19:30")
    assert not r.urania_cards(soup(card.replace("13/01/2027", "13/01/2027 a 19/01/2027")), r.URANIA_AGENDA, a, b)
    assert not r.urania_cards(soup(card.replace("De 18 a 19.30 h", "Hora per confirmar")), r.URANIA_AGENDA, a, b)


ICCUB_LISTING = """
<div class="node node--type-event"><time datetime="2027-01-14T11:00:00Z">14 Jan</time>
  <div class="field-group-title"><span>ICCUB Colloquium</span>
  <span><a class="stretched-link" href="/event/discovery-engines">Discovery Engines</a></span></div></div>
<div class="node node--type-event"><time datetime="2027-01-20T10:00:00Z">20 Jan</time>
  <div class="field-group-title"><span>Thesis defence</span>
  <span><a class="stretched-link" href="/event/a-thesis">A thesis</a></span></div></div>
<div class="node node--type-event"><time datetime="2026-12-01T10:00:00Z">1 Dec</time>
  <div class="field-group-title"><span>Seminar</span>
  <span><a class="stretched-link" href="/event/past-one">Past</a></span></div></div>
"""


def test_iccub_listing_keeps_talks_in_window_with_local_time():
    from bs4 import BeautifulSoup
    from scripts import independent_radar as r
    rows = r.iccub_links(BeautifulSoup(ICCUB_LISTING, "html.parser"), date(2026, 12, 21), date(2027, 4, 19))
    assert list(rows) == ["https://icc.ub.edu/event/discovery-engines"]
    begins, title, label = rows["https://icc.ub.edu/event/discovery-engines"]
    assert (begins.strftime("%Y-%m-%d %H:%M"), title, label) == ("2027-01-14 12:00", "Discovery Engines", "ICCUB Colloquium")


def test_iccub_place_reads_the_room_field():
    from bs4 import BeautifulSoup
    from scripts import independent_radar as r
    doc = BeautifulSoup('<div class="field--label-inline"><div class="field__label">Place</div>'
                        '<div class="field__item">"Aula Magna Enric Casassas", Physics Faculty</div></div>', "html.parser")
    assert r.iccub_place(doc) == "Aula Magna Enric Casassas, Physics Faculty"


def test_crm_venue_home_named_and_away():
    from scripts import independent_radar as r
    assert r.crm_venue("Venue : Centre de Recerca Matemàtica Room : Auditorium") == "Centre de Recerca Matemàtica, Bellaterra"
    assert r.crm_venue("Venue Poble Rural Puig Arnau Pubilló Ctra de Canalda") is None
    assert r.crm_venue("Schedule only, no venue line") == "Centre de Recerca Matemàtica, Bellaterra"


def test_crm_explicit_external_venue_and_per_slot_rooms():
    page = soup('<section id="schedule">' + ''.join(
        f'<div class="crm-v3-day"><h3>{day}</h3>'
        '<div class="crm-v3-slot"><span class="crm-v3-time">16:00–18:00</span>'
        f'<div class="crm-v3-session"><strong>Session {i}</strong><span>Room {room}</span></div></div></div>'
        for i, (day, room) in enumerate([("Wednesday 10 February", 103), ("Monday 15 February", 104)], 1)
    ) + '</section><h3>Venue</h3> Room 103 School of Mathematics and Statistics (FME), '
        'Universitat Politècnica de Catalunya (UPC) Building U, Campus Diagonal Sud '
        'Carrer de Pau Gargallo, 14 08028 Barcelona <footer>Auditorium, Centre de Recerca Matemàtica</footer>')
    a, b = date(2027, 1, 25), date(2027, 2, 15)
    events = r.crm_grid(page, "https://www.crm.cat/course/", a, b, "Algebra", a, b)
    assert [e.venue for e in events] == [
        f"FME-UPC, Edifici U, Carrer de Pau Gargallo, 14, Barcelona · Aula {n}" for n in (103, 104)]
    assert [e.title for e in events] == ["Algebra: Session 1", "Algebra: Session 2"]
    assert r.crm_venue("Speaker from UPC and FME. Venue: Room 12 outside the city") is None
