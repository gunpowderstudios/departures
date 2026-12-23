# Tim’s Timetable

Live at **https://timstimetable.com**

A free, open-source live departure board that works out where you are and shows the transport nearby. It is built to run on a spare tablet in the kitchen or hallway, and it also works on a phone.

It is a static website: no build step, no dependencies, no accounts and no tracking. Feed lookups go through a small caching proxy (see `worker/tt-proxy.js`). The current version is shown in the menu.

## Features

- **Live boards:** nearest stations and stops, auto-detected network, display mode for a spare tablet, 1980s dot-matrix look with chimes and clicks.
- **Plan a trip:** trains, buses or any transport, with place-name suggestions (towns, villages, lodges, not just stations). Remote start and end points fall back to the nearest station, with a friendly lift-or-taxi note and local cab numbers for long walks.
- **Saved trips:** save trips (rail, bus or mixed) and see the next journeys live. Each trip shows a status line (on time, delayed, cancelled or TfL disruption), and the Thermos button gets an alert dot when a saved trip has a problem.
- **Share:** send a station, bus stop or planned trip to a friend as a link.
- **Search distance:** choose how far to look for nearby stops outside London (Automatic, 1 to 50 km).
- **Works offline:** the last departures and journeys are kept on the device and shown, clearly marked, when there is no connection.

## How it works

1. Open the site and allow location access when the browser asks.
2. The app finds the transport network that covers you and switches to it automatically. No settings needed.
3. It shows the nearest stations and stops, refreshes every 60 seconds while visible, and follows you as you move.

If location is blocked or unavailable, search by station, stop, town or postcode instead. Worldwide place suggestions use Photon; where a live provider is not supported, selecting a place opens nearby mapped stops with an explicit no-live-times label. Ireland's NTA live feed requires a developer key and is not connected yet.

| Where you are | What you get |
| --- | --- |
| Great Britain | Live train departures; London bus arrivals; mapped stops elsewhere and nearby BODS vehicle positions in England (not stop predictions); journey planner where supported |
| Switzerland | Public transport departures |
| Belgium | SNCB/NMBS rail departures via iRail |
| Berlin and Brandenburg | BVG departures |
| Norway | Entur departures |
| Hong Kong | KMB and Long Win bus arrivals |
| San Francisco Bay Area | BART and Caltrain (search for your station) |
| Anywhere else | No live board yet. Nearby stops are listed from OpenStreetMap, and you can load a GTFS timetable ZIP from your transport operator for scheduled times |

The board marks timetable-only platforms as "Plan", does not label unknown forecasts as on time, and flags stale or impaired data. The countdown only uses confirmed forecasts. Always check National Rail or your operator before travelling.

## Experimental LED hardware

[Make your own departure board](https://timstimetable.com/make-your-own/) includes the tablet setup guide and a real LED matrix preview. The experimental Raspberry Pi rail client is documented in [led/README.md](led/README.md).

## Experimental railway map

The UK tab includes Great Britain, Northern Ireland and the Republic of Ireland; Europe shows selected continental hubs. Bright dots open the corresponding live board where an existing provider is connected. Muted dots open the same app’s nearby mapped stops view without claiming live predictions. Regional outlines use Natural Earth / World Atlas 1:110m data, and selected rail corridors are schematic rather than exact track routes. The map is not a live vehicle tracker.

## Use it as a display

See the [old tablet setup guide](tablet.html) for easy iPad and Android instructions, screen timeout settings and safe charging.

Open the site in Safari on an iPad and use Share → Add to Home Screen. The cog opens display mode (full screen, keeps the screen awake, dims at night). On an iPad, set Auto-Lock to Never in Settings → Display & Brightness if available. Press `F` on a keyboard to toggle full screen.

The cog also has **Check for updates**, which fetches the newest version from the server, clears the cached copy and reloads. It is handy on older tablets that hold on to an old version.

The look is fixed: the 1980s dot-matrix board, with station chimes and board clicks. The number of departures shown (4, 6, 8 or 10) is in Settings, and defaults to 8.

## Privacy: what leaves your device

Your position is only used in your browser, but finding nearby stops means asking a public service, which receives rounded coordinates:

- **Great Britain:** TfL (London buses) and Trainiac (trains). Postcode lookups go to Postcodes.io, or GetTheData if that fails.
- **Outside London:** OpenStreetMap's Overpass service.
- **Place names:** as you type in the trip planner, the text goes to Photon (OpenStreetMap place search).
- **Live buses nearby (England):** the Buses view shows real buses near you, whether they are getting closer, and a rough minutes estimate.
- **Caching proxy:** train, TfL, postcode, place and map lookups pass through a small Cloudflare Worker (`worker/tt-proxy.js`) that caches answers for a few seconds and keeps the TfL key out of the site. It does not log or store anything about you. If it is unavailable, the app calls the feeds directly.
- **Trip planner:** as you type in the bus and all-transport boxes, stop names go to TfL and postcodes go to Postcodes.io.
- **Other networks:** the network's own open API (BVG, Entur, Swiss Transport API, KMB).

Stations, stops and preferences are saved in your browser. A manually selected regional area can retain rounded search coordinates locally, and a postcode saved as Home is kept on the device. Shared regional boards use a public station as their search anchor rather than including private GPS coordinates. Importing a GTFS ZIP keeps the file on your device.

## Data sources and credits

- Live buses (England, outside and inside London): positions from the [Bus Open Data Service](https://data.bus-data.dft.gov.uk/) (Department for Transport, Open Government Licence), shown under Buses as "Live buses nearby" with a rough straight-line estimate. These are vehicle positions, not timetable arrivals.
- Trains (GB): [Trainiac](https://traini.ac/developers), for personal non-commercial use, fetched through the caching proxy. Check their terms if you use this in a product.
- Buses and journeys in London: TfL Open Data. Journeys elsewhere in Great Britain link out to Traveline and Maps.
- Berlin: BVG via [transport.rest](https://v6.bvg.transport.rest/). Norway: [Entur](https://entur.no/). Switzerland: [transport.opendata.ch](https://transport.opendata.ch/). Hong Kong: [KMB / DATA.GOV.HK](https://data.gov.hk/en-data/dataset/hk-td-tis_21-etakmb).
- Nearby stops worldwide: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via Overpass.
- Station list: see `STATIONS-LICENSE.txt` (ODbL).

## Publishing your own copy

Repository Settings → Pages → Deploy from a branch → `main` → `/ (root)`.

## Accessibility and data confidence

The original green dot-matrix design remains the default. Settings → Clear text mode uses a conventional sans-serif typeface across the site, preserves larger labels and disables the typing effect. Keyboard focus is retained across service refreshes where possible, and system reduced-motion settings are respected. Live forecasts, scheduled times, cached data and unavailable feeds are labelled separately. ETA-only services do not imply punctuality.

## Development checks

Run `node tests/transport.cjs` from the repository root. See [the transport audit and acceptance checklist](TRANSPORT-AUDIT.md) for known coverage limitations and real-device checks.

## Licence

The code is released under the [MIT licence](LICENSE). The station data is under the ODbL (`STATIONS-LICENSE.txt`). Third-party data keeps its own terms, listed above.
