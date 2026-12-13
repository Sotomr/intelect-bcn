# Intelect BCN: agenda i cercles

Primera edició editorial, contrastada el 13/12/2026. La carpeta `web/` funciona amb un servidor estàtic (`python -m http.server --directory web`). El mapa utilitza Leaflet 1.9.4 i OpenStreetMap; les adreces i la llista de seus continuen disponibles si no carreguen els mosaics. No necessita secrets ni cap model d'IA.

**Criteri:** text primari, treball d'investigació o pregunta ben delimitada; moderació o ponents identificats; format de participació explícit. Una xerrada i una tertúlia no són intercanviables. Es distingeix activitat amb data publicada d'un cercle que val la pena seguir però que encara no té nova data confirmada. La confirmació d'una activitat no garanteix plaça.

## Fonts que val la pena integrar

| Font canònica | Descoberta | Política d'entrada |
| --- | --- | --- |
| [Ateneu: agenda](https://ateneubcn.cat/programacio/) i [tertúlies](https://ateneubcn.cat/comunitat/tertulies/) | [Cafè Continental a xarxes](https://linktr.ee/cafecontinental) | Data i accés a la fitxa de la sessió; distingir soci/no soci i lectura prèvia. |
| [CCCB](https://www.cccb.org/ca/calendari) i [Tertúlia Atòmica](https://www.cccb.org/es/w/actividades/tertulia-atomica) | Cicles i grups | Desglossar cada sessió d'un cicle; no duplicar la fitxa mare i la sessió. |
| [Biblioteques de Barcelona](https://agenda500.barcelona.cat/ca/detall/xxi-cicle-de-filosofia-que-es-real_99400792959.html) | Agenda municipal | Prioritzar el cicle i ponent; validar adreça, hora, idioma i inscripció. |
| [Socrates Café](https://www.meetup.com/es-es/socrates-cafe-barcelona/) i [Paso Ligero](https://www.meetup.com/paso-ligero-una-escuela-de-literatura-y-edicion/) | Meetup públic de l'organitzador | Importar la fitxa concreta, no inferir disponibilitat o idioma. |
| [Growth Lab](https://growth-lab.live/), [BIAP](https://biap.ub.edu/calendar/) i [AI Socratic](https://aisocratic.org/events) | Luma, Instagram públic de l'organitzador i agendes de recerca | Xarxes com a radar; data i accés en fitxa pública. No s'incorporen noms de participants ni informació de grups privats. |
| [Ateneu Enciclopèdic Popular](https://ateneuenciclopedicpopular.org/activitats/etiqueta/filosofia/llista/) | Web de l'entitat | No confondre amb l'Ateneu Barcelonès. No inventar una següent sessió. |

## Separació del bot i de la web

El workflow existent envia un digest setmanal a Telegram i actualitza `data/latest_snapshot.json`. La web és una edició manual inicial i no activa enviaments. El pas següent és una sortida diària **sense enviar Telegram** a partir de fonts verificades, i el digest setmanal des del mateix conjunt de dades. El web ha de mostrar l'hora de verificació real, retenir l'última edició vàlida si falla una font i no confondre dates encara no publicades amb absència d'activitats.

Model proposat: id de sessió i del cercle, URL original, inici i fi en Europe/Madrid, barri i seu normalitzats, idioma, preu, accés i preparació publicada, tipus de participació, evidència i data de verificació. Preferir la URL de l'organitzador, donar de baixa dates cancel·lades, mantenir el text editorial i els camps verificats separats. Cap canvi a `main` ni a Telegram en aquesta proposta.
