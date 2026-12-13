# Intelect BCN: automatic public data feed

The workflow checks bounded first-party sources and checks robots before fetching exact HTTPS routes. Read-only collection validates dates, local clock, publisher and allowed links; the publisher has no Python packages to install and accepts only a validated data-only artifact. The dedicated orphan branch contains only `current-events.json`, no code, key, checkpoint or editorial source content.

Endpoint: https://raw.githubusercontent.com/Sotomr/intelect-bcn/intelect-feed/current-events.json

Validation is structural against the original publisher, not a human recommendation, seat confirmation or guarantee of availability. Clock kind `doors` is separate from `starts`. Use `textContent` or framework escaping for all browser text; treat even schema-validated fields as untrusted. Only `https:` source links are allowed and no markup is provided. Source failures are reported independently, with still-future rows `last_known` for at most seven days. It does not publish an empty feed on a first total outage. Local fallback must use the last valid fetch and clearly show staleness.

The branch push condition runs only the authorized integration test; routine scheduling requires this workflow on the GitHub default branch, GitHub Actions enabled, and token permission to update the data ref. GitHub's scheduler is not a precise SLA. The first genuine schedule-triggered run is not proven by a branch push test. Telegram, Site privacy and existing jobs are unchanged.
