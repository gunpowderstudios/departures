# TIMS-timetable

A lightweight kitchen departure board for a spare iPad. Default: Norwood Junction (NWD).

Open the GitHub Pages site in Safari and use Share → Add to Home Screen. In iPad Settings → Display & Brightness, choose Auto-Lock → Never if available. Use the settings cog to choose a station, optional calling-at filter, colour theme, row count, calling points and night dimming.

The app is a static website with no build or dependencies. It uses the Trainiac v1 departures endpoint directly in the browser, for personal non-commercial use only. It refreshes every 60 seconds while visible and backs off after errors. No API key or server is required. Timetable-only platforms are marked Plan, unknown forecasts are not labelled on time, and stale or impaired data is flagged. The countdown only uses confirmed forecasts. Always check National Rail before travelling.

Data: https://traini.ac/developers

To publish: repository Settings → Pages → Deploy from a branch → main → / (root). 

The **Plan a trip** page uses the Trainiac journey endpoint for GB rail journeys within the next 24 hours, including changes and platform information where available. It does not provide fares or bookings.

Version 1.13.4.
