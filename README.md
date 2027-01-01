# vivere-et-cogitare-bcn

Barcino, fons scientiae; iuventus, fons curiositatis. Vivat Barcino et vivat sapere!

Web-App que recull esdeveniments amb densitat intel·lectual a la millor ciutat del món (conferències, debats, geopolítica, cultura), en genera un **digest setmanal** en català (**agrupat per temes**, resum curt, enllaç oficial i **font** de cada línia). 

## Instal·la l'app al mòbil

L'app és pública a **https://sotomr.github.io/vivere-et-cogitare-bcn/** (no cal cap compte). Aquest enllaç és la **versió mòbil**; per a l'ordinador hi ha la **versió web**: **https://sotomr.github.io/vivere-et-cogitare-bcn/web/**. El codi és a https://github.com/Sotomr/vivere-et-cogitare-bcn.

**iPhone (Safari)**
1. Obre l'enllaç amb Safari.
2. Toca el botó **Compartir** (el quadrat amb la fletxa cap amunt).
3. Tria **Afegeix a la pantalla d'inici** i toca **Afegeix**.

**Android (Chrome)**
1. Obre l'enllaç amb Chrome.
2. Toca el menú **⋮** (a dalt a la dreta).
3. Tria **Instal·la l'aplicació** o **Afegeix a la pantalla d'inici**.

Apareix com una app més, amb la icona de Vivere BCN, i s'obre a pantalla completa. Les dades s'actualitzen soles quatre cops al dia.

## Objectiu vs cobertura actual

| Objectiu | Estat |
|----------|--------|
| **Vàries fonts**, no una sola institució | Integrades: **Guia** (CSV), **CCCB**, **CIDOB**, **RSS institucional** (per defecte: IEC, SCM, MACBA, Ateneu, Hangar, Mies, Enginyers; sense mitjans fins que `RSS_FEED_SET=all`). **Gencat** preparat però buit (sense API). |
| **Llegible per temes** (filosofia, política, ciència…) | El digest va per **àmbit** (`classify_area`), barrejant fonts; cada línia indica **pipeline** (`Guia BCN`, `CCCB`, `RSS·…`). |
| **Menys soroll** (cinema repetit, etc.) | Filtre per títols tipus **D’A / Festival de Cinema de Barcelona**; mateix acte diversos dies **agrupat** en un interval. |
| **Robustesa** (xarxa, CSV gran) | HTTP: **reintents** i timeout de lectura configurable (`HTTP_READ_TIMEOUT`). Guia: **reintents** i UTF-16 amb fallback. |
| **Novetats** respecte a execucions anteriors | Registre `seen_event_keys.json` + bloc opcional **Novetats al radar**. |
| **Tot el catàleg ETSO** (totes les sales de la llista) | **No** automàtic: moltes depenen de RSS/ICS inexistents o webs protegides; es van afegint fonts vàlides (`RSS_FEEDS`, `source_catalog`). |

**Millores típiques:** afegir URLs a `RSS_FEEDS`, pujar `MAX_BASE_EVENTS` si vols més Guia, o integrar un **ICS** quan una institució el publiqui.

## Fonts integrades ara

| Tipus | Fonts |
|--------|--------|
| **Dades obertes + scraping** | **Guia Barcelona** (CSV Open Data), **CCCB**, **CIDOB** |
| **RSS** (configurable) | **Per defecte (`all`):** IEC, SCM, MACBA, Ateneu, Hangar, Mies, Enginyers + Ara Cultura, Betevé, Directa, El Crític, Rezero (amb filtre estricte d'agenda). `RSS_FEED_SET=institutional` per excloure mitjans — veure `src/scrapers/rss_feeds.py`. |
| **Stub** | **Agenda Cultural Gencat** (fins tenir API o export) |

El **catàleg complet** de totes les fonts previstes (ETSO) i el seu estat (`integrada` / `rss` / `pendent`) és a **`src/source_catalog.py`**. Les que encara no entren al pipeline solen ser per Cloudflare, falta de feed estable o web només amb calendari visual.

El digest va **per temes** (filosofia, política, ciència…), barrejant totes les fonts; cada línia indica el pipeline (`Guia BCN`, `CCCB`, `RSS·iec`, etc.).

**Feed públic de la web:** el recull un orquestador amb reintents, comprovació d’enllaços, registre de salut i alertes automàtiques; per afegir una web n’hi ha prou amb una entrada a `data/sources.json`. Veure `docs/ORQUESTRACIO.md`.

Documentació: `docs/FONTS.md`, preferències IA: `docs/AI_CONTEXT.md`.

Pots afegir URLs a `RSS_FEEDS` o nous mòduls a `src/scrapers/` i registrar-los a `src/main.py`.

## Ús local

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # només variables locals (no es puja al repo)
python src/main.py
```

Prova sense enviar res:

```bash
DRY_RUN=1 python src/main.py
```

Variables útils: `WINDOW_DAYS`, `MAX_EVENTS_PER_INSTITUTION`, `MAX_BASE_EVENTS`, `APPEND_NOVELTIES`, `RSS_ENABLED`, `RSS_MAX_PER_FEED`, `RSS_FEED_SET` (`institutional` \| `all` \| `media`), `HTTP_READ_TIMEOUT`, `HTTP_MAX_ATTEMPTS`, `GUIA_CSV_URL`, `CCCB_CALENDAR_URL`, `CIDOB_ACTIVITIES_URL`.

## GitHub Actions

El workflow `.github/workflows/intelect-bcn.yml` executa el digest **cada dilluns** (UTC 09:00; ajustable). La durada depèn de la xarxa i dels reintents HTTP (CCCB 504): si cal **més** resiliència, puja `HTTP_MAX_ATTEMPTS` / `HTTP_READ_TIMEOUT` als secrets (el job serà més llarg).

El workflow fa commit de:

- `data/latest_snapshot.json` — última finestra d’esdeveniments enviada
- `data/seen_event_keys.json` — registre de sessions **ja vistes** (per calcular **novetats** de veritat: només apareixen actes nous respecte a execucions anteriors, encara que canviï la setmana del calendari)

Pots executar-lo manualment (`workflow_dispatch`) o canviar el `cron` a diari si vols avisos més sovint.

## Tests

```bash
pytest tests/
```

