from datetime import date
import unittest
from unittest.mock import patch

from bs4 import BeautifulSoup
try:
    from scripts from scripts import independent_radar as r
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
        <div class="mp-user-content"><ul><li>16 de enero: ¿Quién explica el futuro?</li>
        <li>19 de diciembre: El cuerpo irradiado.</li></ul></div>
        <ul><li><p class="mp-listitem-title">19 diciembre</p><p class="mp-listitem-description">11:00 - 13:00 h</p></li>
        <li><p class="mp-listitem-title">16 enero</p><p class="mp-listitem-description">12:00 - 14:00 h</p></li>
        <li><p class="mp-listitem-title">17 febrero</p><p class="mp-listitem-description">11:00 - 12:00 h</p></li></ul>''')
        records = r.cccb_sessions(doc, "https://www.cccb.org/ca/w/activitats/a", self.start, self.end)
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

