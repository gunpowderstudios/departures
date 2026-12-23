# Tim’s Timetable LED edition (experimental)

A Raspberry Pi client for **personal, non-commercial Great Britain rail departures**, reusing the existing Trainiac feed and caching proxy. No browser needed on the Pi. Demo mode runs without network or GPIO. The web preview and config generator are at https://timstimetable.com/led.html.

## Hardware

- Raspberry Pi 4 recommended (the upstream GPIO library does not officially support Pi 5).
- Mini: one 64×32 HUB75 RGB panel. Wide: four matching 64×64 HUB75 panels chained horizontally, 256×64 total.
- Compatible RGB matrix driver/HAT, appropriate power supplies, cables and ventilated housing. Panel current varies considerably; follow manufacturer power and cabling specifications. Do not power panels through the Pi's GPIO. Test a single panel first.
- Example: [64×32 panel](https://thepihut.com/products/64x32-rgb-led-matrix-2-5mm-pitch). Check matching voltage, scan pattern and driver compatibility before purchasing.

## Software

Install a current Raspberry Pi OS and follow the [upstream rgbmatrix Python installation and hardware guide](https://github.com/hzeller/rpi-rgb-led-matrix). Install Pillow and the rgbmatrix Python bindings into the Python environment you will use for the display; the upstream guide covers GPIO permissions and Raspberry Pi configuration. Test its sample programs first. On a computer with Python 3.9+ and time zone data you can run the text demo without any additional Python dependencies.

From the repository root:

```sh
cp led/config.example.json led/config.json
python3 led/matrix.py --demo --preview
python3 led/matrix.py --preview
```

Generate a config on the web preview, or edit led/config.json: station is a three-letter GB CRS code, size is wide or mini, brightness is 1–100 (percent). Copy the config to the Pi before starting. No secrets or location coordinates stored.

Once the driver is installed and tested, use the Python environment containing rgbmatrix, with GPIO permissions as required by the upstream driver. Example (adjust mapping and slowdown for your hardware):

```sh
python3 led/matrix.py --demo --mapping adafruit-hat
python3 led/matrix.py --mapping adafruit-hat
```

If GPIO needs elevated permissions, follow the upstream instructions; do not run unreviewed scripts as root. If using a venv, use its full interpreter path when running with appropriate privileges.

Updates every 60 seconds. UK time, night brightness capped at 8% between 21:00–06:00. Wide board shows four departures; mini scrolls the next destination. Unknown or stale live forecasts are marked NO LIVE, failed requests OFFLINE with no cached predictions. Timetable-only platforms are omitted.

At present this is a prototype: no physical panel validation, sound, wireless phone configuration, auto-start service, other transport modes or enclosure file yet. The browser-based tablet app remains the simplest setup.

Trainiac personal-use data terms: https://traini.ac/developers. See the main repository README for data credits and licensing.
