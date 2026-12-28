# Orquestració de fonts del feed públic

El feed públic (`intelect-feed/current-events.json`, el que llegeix la web) el construeix
`scripts/refresh_public_feed.py`, que delega la recollida a `scripts/orchestrator.py`.

## Què fa cada execució (4 cops al dia, GitHub Actions)

1. **Recull totes les fonts en paral·lel** (8 alhora): els parsers fets a mà de
   `scripts/independent_radar.py` i totes les fonts declarades a `data/sources.json`.
2. **Reintents**: errors transitoris (timeout, connexió tallada, HTTP 429/5xx) es
   reintenten amb espera creixent. Els permanents (403, 404, robots.txt, captcha) no.
3. **Pressupost de temps per font** (120 s): una web lenta no bloqueja la resta.
4. **Retenció**: si una font cau, els seus actes futurs es mantenen com a `last_known`
   fins a 7 dies, així el nombre d'actes no s'enfonsa per una caiguda puntual.
5. **Enllaços**: cada URL d'acte i de reserva es comprova (HEAD, després GET) com a
   molt un cop cada 20 h. Si dona 404/410 o rebota a la portada, l'acte es retira.
   Un error temporal no esborra mai un enllaç que abans funcionava.
6. **Salut**: `source-health.json` (a la mateixa branca de dades) guarda per font les
   fallades seguides, l'últim èxit, l'historial de recomptes i un registre diari de
   cobertura (actes, fonts amb actes, enllaços morts retirats).
7. **Alertes**: si una font falla 3 execucions seguides, o passa d'una mitjana de ≥3
   actes a 0, s'obre (o s'actualitza) una issue amb l'etiqueta `feed-health`. Quan tot
   torna a funcionar, la issue es tanca sola. El resum també surt a la pàgina del job.
8. Si tota l'execució falla, el job la repeteix un cop al cap d'un minut.

## Afegir una web nova (sense escriure codi)

Afegeix una entrada a `data/sources.json`:

```json
{
  "id": "nom-curt",
  "organizer": "Nom visible de l'organitzador",
  "adapter": "tribe_api",
  "url": "https://exemple.cat/wp-json/tribe/events/v1/events",
  "event_host": "exemple.cat",
  "event_path": "/esdeveniment/[^/]+/?",
  "filter": "conferenc|debat|xerrada|presentacio",
  "exclude": "infantil|concert",
  "barcelona_only": false
}
```

| Adaptador | Quan fer-lo servir |
|---|---|
| `tribe_api` | WordPress amb *The Events Calendar* (`/wp-json/tribe/events/v1/events` respon JSON) |
| `ics` | La web publica un calendari iCal (`.ics`, `?ical=1`, enllaç webcal) |
| `jsonld` | La pàgina d'agenda porta `<script type="application/ld+json">` amb `Event` |
| `jsonld_detail` | L'agenda enllaça fitxes; cada fitxa porta JSON-LD `Event`. Cal `detail_link_regex` |
| `json_api` | API JSON (dades obertes, API pròpia del web). Cal `items`, `fields` i, si cal, `url_template`/`params` |

Camps:

- `url`: l'adreça exacta que es baixa (sense redireccions: el client no les segueix).
- `event_host` + `event_path`: només s'accepten enllaços d'actes d'aquest host i amb
  aquest camí (regex sencera). És la protecció contra enllaços estranys.
- `filter` / `exclude`: regex sobre el títol en minúscules i sense accents.
- `barcelona_only`: descarta actes on el lloc no diu Barcelona (per calendaris
  d'institucions amb actes a altres ciutats).
- `enabled: false` desactiva una font sense esborrar-la.

Prova-la en local abans de pujar-la:

```bash
.venv/bin/python scripts/refresh_public_feed.py --days 120 --output /tmp/feed.json \
  --health-output /tmp/health.json --report /tmp/report.md
```

Els tests (`pytest tests/test_orchestrator.py`) comproven que cada font del registre
queda dins la política d'enllaços del feed.

## Recomanacions («Per a tu»)

Cada execució també puntua els esdeveniments dels pròxims 45 dies (feed dels
organitzadors + fitxer editorial) amb `scripts/recommend.py` i publica
`recommendations.json` a la branca `intelect-feed`. La web el mostra com a
portada. Els pesos són a `data/profile.json` → `taste`:

- `topics`: tema, pes (1-5) i patró (sense accents ni majúscules).
- `formats`: suma per a seminaris i debats, resta per a tallers i tertúlies.
- `organizers`: centres de recerca i escena jove local sumen.
- `min_score`, `max_picks`, `highlights`, `max_per_organizer`.

Per canviar què es recomana, només cal editar aquests pesos.

## Pistes per a l'agent editorial

`scripts/leads.py` recull, també 4 cops al dia, el que un robot no pot convertir
en esdeveniment per si sol, i ho publica a `leads.json`:

- arxius de newsletters amb feed (Mailchimp, Substack, RSS) i canals públics de
  Telegram (`t.me/s/<nom>`), definits a `data/leads_sources.json`;
- enllaços que el lector envia al bot de Telegram (només del seu xat).

L'agent editorial les llegeix a cada execució, comprova cada enllaç a la web de
l'organitzador i només llavors afegeix l'esdeveniment.

## Descobriment automàtic de fonts

`scripts/discover_sources.py` s'executa abans del robot, 4 cops al dia, i busca
organitzadors que encara no són a `data/sources.json`. Els treu de:

- `discovery-sources.json` (branca `intelect-editorial`), on l'agent editorial
  apunta cada organitzador nou que troba amb les cerques obertes;
- els organitzadors dels esdeveniments de `editorial-events.json`;
- els enllaços de `leads.json`.

Per a cada web nova busca un feed que un adaptador genèric sàpiga llegir
(calendari de Luma, enllaç `.ics`, API de The Events Calendar, JSON-LD `Event` a
la pàgina o a les pàgines de detall), en fa una fila de registre i la prova.

- **Prova** (`probing`): un cop al dia. Ha de donar actes futurs amb hora i que
  encaixin amb el perfil (`taste` de `data/profile.json`).
- **Promoguda** (`promoted`): després de 3 dies bons entra a les fonts del robot
  (`discovery.json` → `sources`, que `refresh_public_feed.py --discovered` hi
  afegeix). Si menys del 60 % dels actes encaixen amb el perfil, la fila porta un
  filtre de temes. Ids `auto-…`; no obren alertes.
- **Retirada** (`dropped`): 6 execucions seguides fallant o 21 dies sense actes.
- **Sense feed / bloquejada / irrellevant** (`no_feed`, `blocked`, `irrelevant`):
  es torna a provar al cap de 30 dies. L'agent editorial revisa a mà les
  `no_feed` i `blocked`.

Tot queda a `discovery.json` a la branca `intelect-feed`. Per fixar una font
descoberta per sempre (o afinar-la), copia la seva fila a `data/sources.json` amb
un id sense `auto-`.
