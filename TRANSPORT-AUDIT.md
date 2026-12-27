# Transport reliability audit — 23 December 2026

Baseline: v1.14.2 (9fbf328). This pass preserves the existing static site, dot-matrix UI, sound, location and trip-planner work. It is a targeted reliability pass, not a rewrite.

## Findings and changes in v1.14.3

- Shared links for UK boards were applied only if the recipient had previously selected Great Britain. Board URLs now select the network explicitly, support the existing international station adapters, and clear unrelated saved destinations/routes. Explicit network changes clear the old link. Automatic-follow reloads use history state to distinguish a locally generated URL from an externally opened link.
- Regional bus links use the public rail station as a reproducible search anchor; London combined-bus links now reopen nearby routes around that station rather than silently sharing just one route. This is an approximation of the original view, not a private GPS position or an exact snapshot of every local stop. Exact individual route links retain stop IDs.
- Nearby map lookup previously launched proxy, direct Overpass and a mirror even though the shared request engine already retries the direct feed. It now requests the primary through the engine and delays the mirror unless needed. Late responses from abandoned searches do not repopulate a cleared regional area.
- Cached departures could run through the normal live success path. Offline results now disable the live countdown and audio, retain the cached update timestamp and show a saved-data warning. Invalid numeric forecasts and invalid vehicle coordinates are rejected at the data boundary.
- Shell cache and engine asset version aligned with the page release.
- Existing regression coverage extended and a CI workflow added to run it on changes.

## Follow-up — v1.15.8

- Clear text option uses conventional typography sitewide without changing the retro default. System reduced-motion users and clear-text users bypass the character typing animation. Table headers have column semantics; focused calling-point controls are restored on a refresh, and keyboard Tab stays inside an open dialog.
- Rate-limit responses are checked before JSON parsing, so an HTML 429 response cannot trigger a direct-provider retry. Retry-After seconds and dates are handled conservatively.
- Limited and timetable-only boards identify unavailable live predictions immediately. An offline or stale board retains its last-update context and stops showing live countdowns. ETA-only international predictions no longer imply on-time performance without a confirmed timetable.
- Ireland: Irish Rail provides public XML station and departure operations (https://api.irishrail.ie/realtime/index.htm). Before connecting it, verify terms, browser cross-origin access or a deployed proxy route, and the distinction between scheduled-only and real-time records. Ireland and unconnected European regions still use the mapped-stop fallback; no claims of live coverage are made.
- Existing automated transport tests pass; device accessibility and live-feed verification remain open.

## Remaining priorities

| Priority | Existing behaviour | Next engineering task |
| --- | --- | --- |
| P0 | TfL supplies London forecasts; BODS supplies vehicle positions outside London in England. | Obtain licensed stop-level timetable and real-time predictions for regional buses. NaPTAN stop IDs and GTFS/SIRI ET mappings are needed. Positions alone cannot establish arrival or calling times. |
| P0 | Regional map stops use Overpass; lookup may be unavailable; optional NextBuses requires enabled Worker secrets. | Add a cached authoritative stop index for GB and verify NextBuses availability and terms before enabling it. Never invent an arrival time. |
| P1 | Native UK trains, TfL, international adapters, and mapped/position-only boards have separate paths. | Gradually adopt one service schema and shared renderer while retaining source-specific status and columns. |
| P1 | Worker caches responses; browser cache coalesces discovery calls; live boards and planner use separate request paths. | Instrument request counts in tests, add bounded concurrency and TTL policies to timetable and prediction fetches, and assess edge rate limits. CORS is not authentication. Do not enable paid quotas without approval. |
| P1 | Explicit supported-network adapters exist; some locations only have map/GTFS fallback. | Add additional regions one at a time with provider licensing, fixtures and time-zone checks. There is no verified universal live feed today. |
| P2 | UK journey planning and region-specific fallback links. | Test journeys with multi-mode transfers and local stop identifiers; make provider limits apparent. |
| P2 | PWA shell and auto-updates. | Test a real old iPad (installed and browser), sleep/wake, intermittent network and update while following. |

## Acceptance checklist

Run `node tests/transport.cjs` from the repository root. CI runs the same fixture checks and parses the core scripts. These tests use local sample data, not live services. Manually test each location before claiming live coverage:

- Norwood Junction / Crystal Palace: rail forecasts, route 410 in both directions, combined nearby buses, individual route links, offline reload, full-screen controls.
- Brighton, Birmingham, Manchester: named nearby stops, feeds distinguish vehicle positions from stop predictions, regional links in a clean browser.
- Edinburgh and rural Britain: correct nearby railway and bus-stop discovery; no England-only BODS positions represented as live Scottish services.
- Belgium, Berlin, Switzerland, Norway, Hong Kong: open a shared link from a previously selected UK network and vice versa; verify local clocks, service direction and mode filters.
- Unsupported region: mapped stops or imported schedules clearly labelled; no false live predictions.
- Tablet and phone: verify install, follow-location reload, manual network changes, sound quiet hours, offline indicators, and automatic updates.

Worker deployment is separate from GitHub Pages. No Worker configuration or feed credentials changed in this pass. Live API checks and physical device tests remain outstanding.

## v16.00 reliability review (27 December 2026)

Built on v1.15.78. The default display, map, Where to? and journey planner design remain unchanged. The shared request layer now handles board, search, planner, saved trips and international feeds; it deduplicates concurrent calls, uses bounded fresh cache entries, preserves cache age, isolates provider cooldowns and does not retry directly on rate limits. The Worker source restricts supported paths, preserves the retry header, rejects malformed requests and supports an optional rate-limit binding. Separate deployment is required (see `worker/README.md`).

Saved journey status must have a recent live forecast before claiming punctuality. GPS distance from a stop alone cannot establish boarding; a manual confirmation is needed. Railway journey maps are explicitly schematic.

Live-feed spot-checks against the **existing deployed Worker**: rail departures (NWD), NWD–CRW journey (three live journeys), TfL stop search and arrivals at 490001216E, TfL journey results, Photon place search, and Belgium iRail returned HTTP 200. Two compact full-postcode proxy checks returned HTTP 404; retesting the correctly spaced postcode returned HTTP 200, as did district lookup and autocomplete. Full postcode input is now normalised to spaced form in both the browser and Worker. No credentials were changed and no Worker was deployed. A Node SVG test used the actual three journey results, in addition to synthetic direct and connecting journeys; it does not replace the browser check.

Local Chromium could not launch: Playwright's browser binary was absent and its download was blocked. The browser test is included in CI and is a release gate. Physical old-iPad and full-screen checks remain manual. No claim of complete worldwide live coverage.


## v16.0.1 functional verification

- Simon owns the look and UI. No visual redesign was made. The existing mobile menu selector accidentally contained an impossible nested HTML/body selector; corrected it so the Refresh button closes with the other menu actions. The smoke test now checks the intended top-row controls on phones and the one-row header on wider screens.
- Actual HTTP checks against the **existing** Worker returned HTTP 200 for Brighton, Birmingham New Street, Edinburgh Waverley and Norwood Junction rail boards (8 results each), and three rail journeys each for Brighton–Hove, Birmingham–Solihull, Edinburgh–Glasgow Queen Street and Norwood Junction–London Bridge.
- Nearby stop search returned 138 elements for Brighton, 294 Birmingham, 253 Edinburgh and 455 Dublin; Photon Dublin search returned five places. BODS returned 46 Brighton and 73 Birmingham bus vehicle positions for the test bounding boxes. Locations and service counts vary over time; these are not proof of stop-level arrival predictions. Dublin remains mapped-stop coverage, not a live Irish departure integration.
- Browser verification: all seven pages at seven widths passed. Added a planner browser test for direct and connecting rail route maps and offline saved journeys; also replayed actual Trainiac and TfL replies captured during live API checks through the real planner. Fresh-looking saved rail responses can no longer be shown as live estimates; date filtering also uses scheduled times when offline. The saved label follows the active search instead of a delayed status callback.
- No main merge, Pages publication, or Cloudflare Worker deployment. A separate preview host needs its own deployment and permitted origin; do not switch the existing Pages production branch to preview. Physical old-iPad wake/sleep, full-screen and audio remain manual device checks.

- Chromium tablet-size (1024×768) check: enter/exit display mode and readable-text preference persistence passed. This is not a physical iPad test.

## v16.0.3 — independent review follow-up

- Restored the saved trip alert threshold to ten minutes, with minor delays still described accurately. A 30-minute delay or a cancellation remains urgent.
- Rail departures, journey search and saved trip freshness can use the Worker's server time; cached data retains the original response reference and offline snapshots cannot be labelled live. Old proxies without exposed timing fall back to the device clock. This does not correct a tablet's displayed clock or countdowns.
- Request cache is bounded by both entry count and payload length, with recently used entries retained. Short explicit provider retry intervals are honoured (minimum five seconds), with a conservative whole-provider cooldown. Ordinary proxy and direct attempts are bounded to 14 and 10 seconds respectively; Overpass has longer limits. The Worker already cached nearby TfL stop queries for five minutes; added regression coverage, including trailing slash.
- Private feed keys now require the rate-limiting binding before use. This is a deployment prerequisite, not a change to the current Cloudflare configuration. A per-IP limit is not a global quota; monitor usage and maintain provider budgets. See the Worker deployment/rollback checklist.
- The coast and rivers script is included in the offline shell. Route 410's verified destination blinds are preserved; other bus routes retain the provider's display name rather than guessing at terminus aliases.
- Live spot-checks on the **currently deployed** Worker on 27 December: HTTP 200 for health, NWD departures, NWD–CRW journeys, TfL arrivals and both route 410 sequences, TfL journey planning, nearby-stop search, spaced postcode, Photon Cork search and Birmingham BODS positions. Actual route data replay confirmed 8 northbound and 38 southbound onward stops at Cypress Road. Real journey data passed the journey map tests. No new Worker deployed; live response headers, the configured limiter and physical old iPads still require verification after rollout.

## v16.0.4 — Get me home regional routing

- The home shortcut requests a new GPS fix from any planner tab, keeps the saved home destination in the editable fields, and falls back to manual entry if permission is refused. The initial precise-coordinate home request is not persisted in offline journey storage.
- Live spot checks on 27 December 2026 using public station coordinates: TfL returned three full Oxford to Norwood Junction routes (walking, rail, Underground, rail, walking). TfL returned 404 for Birmingham and Edinburgh; Trainiac returned 20 rail options each for Oxford, Birmingham and Edinburgh to Norwood Junction. No new Worker or API credentials needed.
- Full TfL itineraries take priority, including supported locations outside London. If unavailable, the app automatically uses the nearest GB railway station and saved home station via Trainiac. It filters cancelled/past or too-imminent trains and sorts by arrival. Rail-only times explicitly exclude unplanned first and last legs; directions to/from the stations and a prefilled full journey are offered. These are not a guaranteed connection or door-to-door estimate.
- Outside supported GB coverage, a prefilled international transit directions link is offered. No claim of worldwide integrated routing: additional licensed provider feeds would be needed. Existing Simon UI styling unchanged.
- Browser regressions cover world-tab GPS, full journeys, fallback rail maps, empty responses, international handoff, denied location, and avoiding persistent GPS query history.

## v16.0.5 — home journey retry and icon

- Reproduced Oxford station to the reported home postcode: the deployed TfL feed returned HTTP 200 and three complete itineraries with either spaced or compact postcode, and with geocoded coordinates. The user's screenshot showed the legacy All transport error message, which can occur if Find journeys bypasses the automatic home shortcut.
- Both the shortcut and Find journeys to the saved home now use the same regional route path (current location or a recognised typed rail station/coordinate); postcode comparison accepts either format. Preserve explicit time/date/preferences on manual searches, keep the Find button disabled during the home lookup, and fall back to the rail journey even after an HTTP 404. Unknown free-text origins continue through the ordinary planner; if it resolves coordinates, the home path is reused.
- The three Get me home controls use the agreed house-with-inward-arrow icon, retaining size, colour and accessible labels.
- Added browser regression coverage for the exact reported URL and saved postcode, GPS granted/denied, manual Oxford origin, and pressing Find journeys again after TfL fails. No Worker deployment needed.

## v16.0.6 — rail journey plotter

- National Rail journey cards (including the Get me home fallback) now use the existing vertical route plotter. Every rail leg and change is represented, even when the operator is unchanged. Cross-station interchanges use a dashed, explicitly labelled transfer without asserting a walking route.
- The plotter uses the same scheduled/estimated times as the card and does not depend on map coordinates. The desktop diagram and mobile expandable strip retain Simon's existing design; the separate Map button and data providers are unchanged.
- Added browser checks for direct and changing trains, cross-station interchanges, mobile expand/collapse, desktop resizing, and regional home journeys.

## v16.1 reliability branch

- Low-volume production monitor: `python3 tests/live-health.py` (five UK rail locations, London nearby stops and bus arrivals, national and TfL journeys, postcode/place search, Belgium and Switzerland, regional capability, production shell). It checks response structure, availability, and Trainiac freshness against server time, not the device clock. The offline validation tests run in CI. Empty overnight boards are informational, not automatically faults. No real private addresses are used.
- The shared request engine makes at most one direct retry after corrupt JSON or a too-old proxy forecast, as it already does for timeouts and ordinary 5xx responses. Explicit upstream rate limits are never bypassed. Direct-only requests have their own cache identity.
- Temporary upstream failures can show valid device-local snapshots labelled offline; malformed provider responses cannot replace those snapshots. A browser offline event immediately invalidates the live countdown.
- Regional bus predictions still require a licensed/provider-enabled stop forecast feed. The existing live-position fallback is not an arrival forecast; neither new credentials nor paid services have been enabled.
- No design changes or Cloudflare deployment. Physical older iPad testing remains separate.
