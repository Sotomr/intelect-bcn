# Intelect BCN web (v25)

Front end of the Intelect BCN agenda: Catalan by default with an English switch,
a programme that always covers today plus the next 6 days, and a map of the next
30 days.

The page reads, in this order:

1. `data-v7.js`, the hand-curated editorial agenda. It lives only on the private
   ChatGPT Sites project (`appgprj_6b1df035a74c8191a2f2b8e443b1d6ce`) and is not
   in this public repository; without it the page still works with the two feeds below.
2. `intelect-editorial/editorial-events.json`, written twice a week by the
   research agent (`docs/EDITORIAL_AGENT.md`).
3. `intelect-feed/current-events.json`, the daily organiser feed
   (`docs/PUBLIC_EVENT_FEED.md`).

Preview locally with `python3 -m http.server 8765 -d web` and open
http://localhost:8765 (paths are root-relative, so opening the file directly does
not work).

To publish, copy these files into the Sites project's `dist/` (next to
`data-v7.js`) and publish it from Codex with the Sites connector.
