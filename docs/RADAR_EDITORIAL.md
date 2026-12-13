# Intelect BCN: calendari, mapa i radar

## Experiència

`web/` conté l'agenda mòbil privada publicada separadament a Sites. Mostra set dies a partir d'avui i permet canviar de setmana o obrir totes les dates anunciades. Els filtres distingeixen disciplines, lectura, diàleg i xerrada. Les fitxes separen l'enfocament, la preparació i el tipus de participació quan són coneguts. El mapa no crea marcadors per a llocs pendents de confirmar. La icona i el manifest permeten afegir-la a la pantalla d'inici sense App Store; no hi ha còpia persistent automàtica de dades privades per al mode fora de línia.

Llista local: `python -m http.server --directory web`. El mapa utilitza Leaflet 1.9.4 i OpenStreetMap. Les adreces i el mapa extern continuen disponibles si no carreguen els mosaics.

## Criteri i fonts

La pestanya Círculos y fuentes conté 24 organitzadors i agendes amb enllaços públics. Alguns són comunitats on es pot tornar, no fonts de cites immediates. Exemplars: Begudes amb Classe i Deep Dive (recerca o humanitats al bar), Cafè Continental i Nits de Pàgines (programació explícita per a 18–30), Cronopios i Can Carol (debat participatiu), Altaïr/UB (ciència i ciutat), Canòdrom (tecnologia cívica), LARC (art), CIDOB (geopolítica), Casa Orlandai (economia i lectura) i La Model (història i memòria). Xarxes públiques serveixen per descobrir, no per inventar hora, sala o places. No s'obtenen perfils de participants ni contingut de grups privats.

## Extracció molt abans de publicar

`python scripts/independent_radar.py --days 50 --output /tmp/intelect-radar.json` consulta les fonts compatibles i desa candidats i salut de cada font. No necessita secrets ni utilitza models. `python -m pytest -q tests/test_independent_radar.py` prova les dates locals, els canvis d'any i hora, les cancel·lacions i els estats de font.

El radar consulta Ateneu, Can Carol, Cafès Científics UB, LARC, Canòdrom, CCCB Tertúlia Atòmica, BIAP i Ateneu Enciclopèdic Popular. Els estats `no_dated_candidates`, `unavailable` i `manual_watch` no signifiquen el mateix. Un lloc amb error no equival a cap activitat. Les xarxes i calendaris no verificats es mantenen com a fonts manuals, sense saltar controls d'accés. Els candidats no són una promesa de plaça i no apareixen automàticament a la guia fins que s'hagin contrastat.

El workflow en aquesta branca prepara un artifact diari quan s'integri a la branca per defecte. No escriu a `main`, no publica la web, no envia avisos i no canvia el workflow existent de Telegram. Primera ampliació editorial: revisada 13/12/2026.
