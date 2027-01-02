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
| `theme.js` | The **Theme** setting (`html[data-theme]`, stored as `tt-theme`), on every page. Each window keeps its own theme; new windows start with the last one chosen. There are two: **Dot Matrix** (`dots`, the default) and **Train Flip** (`flip`). Dot Matrix is the base look; style Train Flip with `html[data-theme="flip"]`. |
| `flaps.js`, `flaps.css`, `flaps-plan.css` | Train Flip's split-flap board for trains. `render()` in `index.html` builds the rows as usual, then `TTFlaps.render()` puts flaps over them. Everything is under `html.flaps`. On `trip.html`, `plan()` puts flaps over journey times and platforms as `trip.js` writes them, and `flaps-plan.css` holds the page's Train Flip look. |
| `blinds.js`, `blinds.css` | Train Flip's roller-blind board for buses (and trams, which use the bus board). `render()` in `index.html` builds the rows, then `TTBlinds.render()` hangs a blind over each route number and destination. Everything is under `html.blinds`. |
| `lamps.js`, `lamps.css` | Train Flip's dot-matrix signs for the Tube, DLR, River and Transit tabs (the lists in `#modeBoard`). It watches that section and draws the signs over each row; `tick()` updates its clock. Everything is under `html.lamps`. Not to be confused with the Dot Matrix theme. |
| `flaps-pages.css` | Train Flip look for the other pages. Linked from `map.html`, `about.html`, `make-your-own/index.html` and `led.html`. |
| `display.js` | Display (full-screen) mode and the cog menu. |
| `sw.js` | Service worker: `CACHE` name plus `STATIC` list of cached files. |
| `dotmatrix.css` | Dot-matrix font settings and minimum text sizes (`--dm-*` variables). |
| `accessibility.css` / `.js` | The **Readable text** setting (`html.readable-text`): switches everything to a system font. |
| `planner-readability.css` | Readable forms on the planner and in the location popup (system font for form text). |
| `ui.css` | Shared UI rules loaded on every page: headline sizes, the button style, the Departures button. |
| `worker/tt-proxy.js` | Caching proxy for live feeds. |
| `led/` | Python driver for a physical LED panel. |
| `tools/doto-font/` | Scripts that build the Doto fonts, with a README. Not used by the site. |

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
  - only the theme's own fonts are loaded (the `doto-400` pair and `roboto-condensed-500.ttf`, plus `roboto-condensed-300.ttf` and `jost-460.ttf` in Train Flip);
  - the live board header stays on one row;
  - the Departures button sits beside the title;
  - buttons are 44px or 30px tall, and inputs, selects and the transport tabs are 44px;
  - page titles are 30px.

  It checks Dot Matrix; run `THEME=flip node tests/ui-smoke.cjs` for Train Flip. `WIDTHS=360,390` limits the widths, so runs can go side by side.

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

"Cancelled" is red, `#ff5a4f`, on every board and page in both themes (end of `ui.css`). "Delayed" keeps each theme's own colour.

The yellow typing flash on new departures stays.

**Font**

- There's one dot-matrix font, our own version of Doto 400 (`doto-400.ttf`, licence in `doto-OFL.txt`), used under the names "Trainspot LED", "LED" and "Matrix". The first dot-matrix font, `retro-led-tight.ttf`, was removed with the original theme. Don't add another font file, except for a theme. It keeps Doto's 7-dot capitals, but the dots are round and larger, letters take only the width they need, the space is half width, and several characters are redrawn (including 0, 1, 5, 6, 9, A, B, D, V, &, a 6-dot-wide M and W, the colon and some lowercase letters). Digits are equal width except the narrower 1, so the clock uses fixed-width cells (end of `ui.css`). In `doto-400.ttf` lowercase letters draw as capitals; `doto-400-mixed.ttf` has real lowercase. Don't replace either with a download from Google Fonts.
- In Dot Matrix, the dots are for the boards, page and popup titles, map station names and the masthead. Buttons, labels, column headings, forms and reading text are in Roboto Condensed (`roboto-condensed-500.ttf`), in upper and lower case, without the glow, so the boards stand out (end of `ui.css`). New text is Roboto Condensed unless you add it to the list there.
- Train Flip shows trains on a split-flap board, like London stations in the 1970s and 80s (`flaps.js`, `flaps.css`). Times are one flap per digit, names are in capitals, and only flaps whose value changes move. The font is Roboto Condensed at weight 500 (`roboto-condensed-500.ttf`, licence in `roboto-condensed-OFL.txt`), used only for the board. Letters are `#e5e2d5`, late trains `#ffc53d`, the board `#131313`. Elizabeth line and Overground trains have the line's name in small letters, `#a48fe0` (lighter than its official `#6950a1`, which is too dark here) and `#ee7c0e`, at the right of the destination, or beside the arrival time on phones (`lineName()`). Their destinations stay off-white.
- On the train page, the station name, clock, next train and an opened train's calling points are flaps too, and the buttons and labels use the same font in upper and lower case. The seconds flap silently. `TTFlaps.head()` updates the header every second from `tick()`, copying the real elements beside the flaps.
- On the train board every column heading lines up with the left edge of its flap. `columns()` in `flaps.js` sets the widths of Departs and Arrives from the flap size, which keeps the gaps after them small; Destination takes the space left over.
- **Captions** on Plan a trip (`.hint`, and the line under "Set your home") are 15px, normal weight and grey, close under what they explain. In Train Flip they use the light weight, `roboto-condensed-300.ttf` ("Flap Condensed Light").
- Plan a trip and Get me home use the same colours and font in Train Flip. Only journey times and platforms are flaps; forms stay plain text. The route line and map are recoloured by CSS from the colours `trip.js` draws with, so if you change those colours, update `flaps-plan.css`.
- All the popups (Settings, location, Saved trips and Where to?) match Plan a trip in Train Flip, for trains and buses alike (end of `flaps.css`). Problems on a saved trip are amber.
- `board-flaps.png` is the picture at the top of Make your own in Train Flip (Dot Matrix shows `og-image-v2.png`).
- The railway map, About, Make your own and the LED page match in Train Flip too (`flaps-pages.css`: general page rules first, then each page). The LED panel preview stays green, because it shows real LEDs. Reading text is 18px in the normal weight; the light weight is only for captions. The map is recoloured by CSS from the colours `rail-map.js` draws with, so change both together. `flapFont()` places its labels for the narrower font.
- In Train Flip, buses are on roller blinds, like the ones on London buses (`blinds.js`, `blinds.css`). The font is Jost at weight 460 (`jost-460.ttf`, licence in `jost-OFL.txt`), used for the whole bus page except the popups, masthead and foot of the page. Destinations are in capitals and everything else is in normal lettering. Only route numbers and destinations roll, passing up to three names printed in between; the stop and times are still. Names too long for one line are printed in two.
- The blinds' print is a soft yellow, `#dad25d`, on `#21211c` cloth (`--blind-ink` and `--blind-cloth` at the top of `blinds.css`). Labels and timetabled times stay grey. London's trams use the same blinds in Tramlink green, `#84b817` (`html.trams`). Trams are the same green everywhere, including the journey map (`routeMapMode()` in `trip.js`) and the tag in Where to? (`dotmatrix.css`). Dot Matrix buses keep their brighter `#ffe34c`.
- Dot Matrix uses the same transport colours as Train Flip for the Tube, DLR, River, trams and the other tabs (`--transport`, end of `ui.css`), with off-white headings. If you change a colour, change it in `lamps.css` or `blinds.css` too. Trains stay green, and buses are yellow in and outside London.
- In Train Flip, the Tube, DLR, River and Transit tabs are dot-matrix signs, like the ones on 1980s Tube platforms (`lamps.js`, `lamps.css`): round dots on `#17140e`, in normal lettering. The colour depends on the transport (`--lamp` at the top of `lamps.css`, chosen by `html[data-transport]`, which `openMode()` sets): Tube amber `#e3a440`, DLR `#00a4a7`, boats `#00a0e2`, trams `#84b817`, everything else off-white `#e5e2d5`. Letters are drawn dot by dot on a canvas, from the shapes in `BITS` (taken from `doto-400-mixed.ttf`), so lit dots always sit on the grid of unlit ones. If the font's letters change, update `BITS`. New text scrolls up a row of dots at a time, and long names get a finer grid. The column headings are the labels' off-white, `#b5b3a8`.
- The brand's name and icon take the colour of the transport being shown, in both themes (`--ink`). Other pages use the theme's main colour. The icon is an inline SVG drawn with `currentColor`, repeated in each page's header, so change all six together. In Train Flip it's replaced by another icon (`.mode-icon` in each page's header, chosen at the end of `ui.css`): the transport's on the live board (Metro uses the Tube's), and the page's own elsewhere. Plan, Get me home and the map use the icon from their button, About an \"i\", and Make your own and the LED page a departure board.
- In Train Flip, the masthead (brand and strapline) is in Roboto Condensed on every page, whatever transport is showing (end of `ui.css`). The line at the foot of every page is in Roboto Condensed (end of `ui.css`). That line is the labels' off-white, `#b5b3a8`, on every page. Readable text shows the normal rows instead of flaps, blinds or signs. The typing effect for new trains is off while the flaps are on. Each falling flap makes a soft tick instead (`flap()` in `station-sounds.js`), which follows the Sound button, volume and quiet hours.
- Flap text is drawn by CSS from `data-v`, and the row's real text stays in the page for screen readers. Don't put text inside the flaps.
- Board information (statuses, calling points, operators, the "Next Train" label) is in upper and lower case, using the `-mixed` font files as "Board Mixed" (end of `ui.css`). The station name, destinations, the time to the next train, headings stay in capitals.
- It has one weight. Always use `font-weight:400` and `font-synthesis:none`, because a faked bold smears the dots.
- Letter spacing: `.05em` for headlines and `.08em` for other dot-matrix text in `dotmatrix.css`, but both themes override it with normal spacing (end of `ui.css`), because the font already has room round its letters.

**Headlines** (in `ui.css`)

- Page titles (`h1`) and popup titles are 30px.
- Section headings (`h2`) are 22px.
- The board's station name (`#stationName`) is part of the display, so it keeps its own size.

**Buttons** (in `ui.css`)

- **Default:** 44px tall. Inputs and selects are the same height, in every theme.
- **Small:** 30px tall, for popup action rows such as Cancel, Save, Done and More options, and for the board's Next 30 mins and Reset.
- **Text:** Roboto Condensed 16px, upper and lower case, padding `6px 10px`, border radius 8px.
- **Not selected:** grey border and grey text. **Hover:** green border only. **Selected** (`.active`, `aria-pressed="true"`, `aria-expanded="true"`): green border and green text.
- **Main action** (`.primary`): strong green outline and green text, turning solid green only while pressed. Don't use solid green with dark text.
- **Focus ring:** only for the keyboard (`:focus-visible`), never after a click or tap.
- **Icons:** 22px in header buttons, 20px for chevrons.
- **Chevrons:** use an SVG chevron, not the `‹` or `›` characters, which sit low in this font.
- **Left alone on purpose:** suggestion rows (`k-…`, `role=option`), the board's destination rows (`.train-toggle`) and the "Select live location" card.

**Page frame**

- Every page has the live board's width (1680px at most), side margins and masthead, so nothing moves when you change page (end of `ui.css`). The sizes match `--board-x` and `--board-y` in `index.html`, so change them together. Reading text is at most 760px wide.
- The strapline sits beside the name from 701px, and is hidden on phones.

**Cards**

- Cards (`.panel`, `.journey`, `.guide-card`, the map's `.station-panel` and `.device`) have 16px padding at every width (`ui.css`).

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
| All | Where to?, Location and a menu button (`#menuToggle`) always show. The menu button adds `.icons-open` to the header, which shows the others: Saved trips, Map, Refresh, Sound, Share, Settings. Plan and Get me home are reached from Where to?. These rules are in `dotmatrix.css` and apply only to `header.has-menu`, which is the live board's header. |
| Phones (≤700.98px) | Title on the left, no strapline, buttons at the top right. Opened buttons go on a row below, then the transport tabs (Trains, Buses, Trams…). Nearby stations are behind a button (`#quickToggle`), closed by default. |
| 701–1199px | Title on the left and buttons on the right, on one row. Tabs full width below. |
| 1200px and up | Title on top. Tabs left, buttons right, on one row. |

The tab row gets `.has-extra` when there are more transport tabs (Trams, Metro…). Test with those tabs as well as just Trains and Buses.

**Overriding styles**

- `index.html` CSS is layered, with many `!important` and ID rules.
- New rules are appended near the end with high specificity. A `:not(#x1)` suffix raises specificity without matching anything.
- Avoid `:is()` and other newer selectors: old wall-mounted tablets run this. `:has()` is only used where losing it degrades gracefully.

**Before committing UI changes**

- Check 360, 390, 600, 700, 701, 1000 and 1280px wide.
- Check display mode, the Readable text setting, and at least one popup.
- Run `node tests/ui-smoke.cjs`.
