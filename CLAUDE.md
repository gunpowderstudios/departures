# Tim's Timetable

Live departure boards and a journey planner in a 1980s dot-matrix style. Live at https://timstimetable.com.

## How it's built and deployed

- **Static site.** No build step and no dependencies: edit the HTML, CSS and JS directly.
- **Deploys:** GitHub Pages builds from `main` (CNAME `timstimetable.com`), so a push to `main` is live within a minute or two.
- **Owner:** Tim (GitHub `gunpowderstudios`). Simon also pushes, and both of us often commit straight to `main`. Fetch before starting, and again before bumping the version, because main moves fast.
- **Bigger or riskier changes** go on a branch with a PR for Tim. Small, tested fixes can go straight to `main` when asked.
- **Local preview:** `python3 -m http.server 5500` in the repo, then open http://localhost:5500. The service worker caches the app, so hard-refresh (Cmd+Shift+R) to see changes.

## Files

| File | What it is |
|---|---|
| `index.html` | The live board. Large inline CSS and JS, including the header, popups (Settings, Find local transport, Saved trips, Where to?) and display mode. |
| `trip.html`, `trip.js` | Plan a trip; `trip.html?home=1` is Get me home. |
| `map.html`, `rail-map.js` | Railway map. Data in `map-*.json`. |
| `about.html`, `make-your-own/index.html`, `led.html` | Content pages. `make-your-own/` uses `<base href="../">`. `tablet.html` only redirects to it. |
| `thermos.js` | Saved trips. Older code and storage keys still say "thermos"; users see "Saved trips". |
| `display.js` | Display (full-screen) mode and the cog menu. |
| `sw.js` | Service worker: `CACHE` name plus `STATIC` list of cached files. |
| `dotmatrix.css` | Dot-matrix font settings and minimum text sizes (`--dm-*` variables). |
| `accessibility.css` / `.js` | The **Readable text** setting (`html.readable-text`): switches everything to a system font. |
| `planner-readability.css` | Readable forms on the planner and in the location popup (system font for form text). |
| `ui.css` | Shared UI rules loaded on every page: headline sizes, the button style, the Departures button. |
| `worker/tt-proxy.js` | Caching proxy for live feeds. |
| `led/` | Python driver for a physical LED panel. |

## Releasing: version and cache busting

Every release bumps the version, currently `v16.x`, in four places:

1. `index.html`: menu info, `… · v1.15.33</div>`.
2. `index.html`: `<span class="version-stamp" …>v1.15.33</span>`.
3. `trip.html`: `<span class="version">v1.15.33</span>`.
4. `sw.js`: `var CACHE='trainspotting-shell-v1.15.33';`.

Also bump the `?v=` number of every CSS or JS file you changed, wherever it's linked (all HTML pages and the `STATIC` list in `sw.js`). Otherwise browsers keep the old copy.

Before bumping, check `origin/main` for the current version, because Tim may have used the next number already. The `release` skill (`.claude/skills/release/`) does all of this.

Commit messages look like `v1.15.33: short summary`, then a plain-English bullet list of what changed for users.

## Tests

- **Plain Node scripts:** `node tests/transport.cjs`, `node tests/bus-calling.cjs`, `node tests/rail-map.cjs`, `node tests/map-gestures.cjs`, `node tests/reliability.cjs`, `node tests/worker.cjs`, `node tests/journey-map.cjs`, `node tests/saved-trips.cjs`, `node tests/disruptions.cjs` and `node tests/offline-files.cjs`. The last one fails if a page asks for a CSS or JS file under a different `?v=` number from the one in `sw.js`, which would break the page offline. They need Node 18 or later. GitHub Actions runs them on every push, along with `node --check` on the main scripts.
- **Browser smoke test:** `node tests/ui-smoke.cjs`. It covers every page at 7 widths and checks:
  - no script errors and no sideways scroll;
  - only `retro-led-tight.ttf` is loaded;
  - the live board header stays on one row;
  - the Departures button sits beside the title;
  - buttons are 44px or 30px tall;
  - page titles are 30px.

  The additional `node tests/planner-browser.cjs` checks the journey planner in a browser. The additional `node tests/board-recovery.cjs` checks kiosk offline/online recovery and preservation of last-known boards. These browser tests need Node 20 or later, Playwright and Chrome, which aren't repo dependencies. Install Playwright with `npm i -g playwright`; the test finds a global install, or point `PLAYWRIGHT_PATH` at a playwright folder. The repo's `.tool-versions` asks asdf for Node 24.

- **Live production check:** `python3 tests/live-health.py`. This probes the real public endpoints without any credentials or private locations; it is deliberately separate from the mocked push/PR checks. Valid empty boards and the known unavailable regional prediction capability do not count as an outage. `python3 tests/health-validation.py` tests the checker without network access. A 403 from a restricted environment needs independent verification before calling it a service outage.

## Design rules

These were agreed with Simon. Keep them when changing the UI.

**Colours**

| Name | Value |
|---|---|
| Green (one green everywhere) | `#80ff48` |
| Panel | `#08160c` |
| Background | `#030905` / `#060c08` |
| Grey text | `#b9d9b6` |
| Grey border | `rgba(150,160,150,.4)` |
| Lines | `rgba(140,172,139,.3)` |
| Mapped-only stations on the map | `#91ad86` |

The yellow typing flash on new departures stays.

**Font**

- There's one dot-matrix font: `retro-led-tight.ttf`, used under the names "Trainspot LED", "LED" and "Matrix". Don't add another font file.
- It has one weight. Always use `font-weight:400` and `font-synthesis:none`, because a faked bold smears the dots.
- Letter spacing: `.05em` for headlines and `.08em` for other dot-matrix text (as in `dotmatrix.css`).

**Headlines** (in `ui.css`)

- Page titles (`h1`) and popup titles are 30px.
- Section headings (`h2`) are 22px.
- The board's station name (`#stationName`) is part of the display, so it keeps its own size.

**Buttons** (in `ui.css`)

- **Default:** 44px tall.
- **Small:** 30px tall, for popup action rows such as Cancel, Save, Done and More options, and for the board's Next 30 mins and Reset.
- **Text:** dot-matrix 14px, uppercase, padding `6px 10px`, border radius 8px.
- **Not selected:** grey border and grey text. **Hover:** green border only. **Selected** (`.active`, `aria-pressed="true"`, `aria-expanded="true"`): green border and green text.
- **Main action** (`.primary`): strong green outline and green text, turning solid green only while pressed. Don't use solid green with dark text.
- **Icons:** 22px in header buttons, 20px for chevrons.
- **Chevrons:** use an SVG chevron, not the `‹` or `›` characters, which sit low in this font.
- **Left alone on purpose:** suggestion rows (`k-…`, `role=option`), the board's destination rows (`.train-toggle`) and the "Select live location" card.

**Departures button**

- Every secondary page has `<a class="back" href="./">` at the top right: an SVG left chevron plus "Departures", in the usual button style.
- On narrow phones, the title wraps onto two lines so the button stays beside it.

**Readable text**

Any rule that forces the dot-matrix font, uppercase or letter spacing must be written as `html:not(.readable-text) …`, so that setting keeps working.

**Popups**

- They close on a click outside them.
- `#locationOverlay` can have extra classes (`overlay open simple`), so test with `classList.contains('open')`, not by comparing `className`.

## Layout and CSS conventions

**Breakpoints** meet at `.98px` (for example `max-width:700.98px` and `min-width:701px`). Whole-pixel pairs leave a gap that breaks the layout at 150% zoom.

**Live board header**

| Width | Layout |
|---|---|
| Phones (≤700.98px) | Title on the left, no strapline. Only Location and a menu button (`#menuToggle`) at the top right. The menu button adds `.icons-open` to the header, which shows the other buttons: Home, Plan, Saved trips, Map, Where to?, Refresh, Sound, Share, Settings. Transport tabs (Trains, Buses, Trams…) below, just above the stations. These rules are in `dotmatrix.css` and apply only to `header.has-menu`, which is the live board's header. |
| 701–1199px | Title on top. Buttons on the right, ending with the cog. Tabs full width below. |
| 1200px and up | Tabs left, buttons right, on one row. |

The tab row gets `.has-extra` when there are more transport tabs (Trams, Metro…). Test with those tabs as well as just Trains and Buses.

**Overriding styles**

- `index.html` CSS is layered, with many `!important` and ID rules.
- New rules are appended near the end with high specificity. A `:not(#x1)` suffix raises specificity without matching anything.
- Avoid `:is()` and other newer selectors: old wall-mounted tablets run this. `:has()` is only used where losing it degrades gracefully.

**Before committing UI changes**

- Check 360, 390, 600, 700, 701, 1000 and 1280px wide.
- Check display mode, the Readable text setting, and at least one popup.
- Run `node tests/ui-smoke.cjs`.
