from datetime import date

from bs4 import BeautifulSoup

from scripts import cinema_sources as cs

START, END = date(2027, 1, 11), date(2027, 1, 17)

FILMOTECA = """<div class="card"><div class="hour">20:00</div>
<a href="https://calendar.google.com/calendar/r/eventedit?text=x&amp;dates=20270113T190000Z/20270113T190000Z">G</a>
<div class="titl"><a href="/web/ca/film/le-cri-des-gardes">Le cri des gardes</a></div>
<div class="text-alternative"><a href="/web/ca/cicle/claire-denis">Claire Denis</a></div>
<button onclick='javascript:alert("Presentació i col·loqui a càrrec de Claire Denis");'>Convidats/des</button></div>
<div class="card"><a href="x?dates=20270114T190000Z/">G</a><div class="titl"><a href="/web/ca/film/eraserhead">Eraserhead</a></div></div>
<div class="card"><a href="x?dates=20270117T160000Z/">G</a><div class="titl"><a href="/web/ca/film/casper">Casper</a></div>
<div class="text-alternative"><a>FilmoXica</a></div><button onclick='alert("Presentació a càrrec de Docents")'>C</button></div>"""

ZUMZEIG = """<a class="film tipo_paralleles" href="/cinema/films/pedra-patria/"><h2 class="filmtitle">Pedra pàtria</h2>
<div class="session">Dc 13.1.27 <span class="hour">(21:00)</span></div>
<div class="session">Dj 14.1.27 <span class="hour">(19:00)</span> <span class="acompanyat">*</span></div></a>
<a class="film tipo_infantil" href="/cinema/films/neva/"><h2 class="filmtitle">Neva!</h2>
<div class="session">Dg 17.1.27 <span class="hour">(17:00)</span> <span class="acompanyat">*</span></div></a>"""

MOOBY = """<a href="yo-soy-rocky" class="event" x-ref="tt1234567">x</a><script>window.shops = {"29": {"events": [
{"locale_title": "Yo soy Rocky (VOSE)", "keywords": "Eventos", "imdbid": "tt1234567", "performances": [{"time": "20270114200000"}]},
{"locale_title": "Tosca - En directe des de la Royal Opera House", "keywords": "Eventos,Opera y Ballet", "imdbid": "tt9", "performances": [{"time": "20270115200000"}]},
{"locale_title": "Avatar", "keywords": "", "imdbid": "tt8", "performances": [{"time": "20270115200000"}]}
]}};</script>"""


def fake(html):
    return lambda url, **kw: BeautifulSoup(html, "html.parser")


def test_filmoteca_keeps_guest_sessions_in_local_time(monkeypatch):
    monkeypatch.setattr(cs.radar, "read", fake(FILMOTECA))
    got = cs.filmoteca({"organizer": "Filmoteca de Catalunya", "url": "https://www.filmoteca.cat/web/ca/view-agenda-setmanal"}, START, END)
    assert [(e.title, e.date, e.time) for e in got] == [
        ("Le cri des gardes: Presentació i col·loqui a càrrec de Claire Denis", "2027-01-13", "20:00")]
    assert got[0].url == "https://www.filmoteca.cat/web/ca/film/le-cri-des-gardes"


def test_zumzeig_keeps_only_accompanied_adult_sessions(monkeypatch):
    monkeypatch.setattr(cs.radar, "read", fake(ZUMZEIG))
    got = cs.zumzeig({"organizer": "Zumzeig", "url": "https://zumzeigcine.coop/cinema/sessions/"}, START, END)
    assert [(e.date, e.time) for e in got] == [("2027-01-14", "19:00")]


def test_mooby_keeps_event_screenings_with_film_page(monkeypatch):
    monkeypatch.setattr(cs.radar, "read", fake(MOOBY))
    got = cs.mooby({"organizer": "Mooby Balmes", "url": "https://www.moobycinemas.com/balmes", "theater_id": 29}, START, END)
    assert [(e.title, e.url, e.time) for e in got] == [
        ("Yo soy Rocky (VOSE)", "https://www.moobycinemas.com/yo-soy-rocky", "20:00")]
