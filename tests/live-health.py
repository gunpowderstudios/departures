#!/usr/bin/env python3
"""Low-volume production smoke checks. No credentials, GPS or personal addresses.
Run independently of mocked CI tests: python3 tests/live-health.py
"""
import concurrent.futures
import datetime as dt
import email.utils
import json
import os
import re
import ssl
import urllib.error
import urllib.request

SITE = "https://timstimetable.com"
PROXY = "https://tt-proxy.tim-c02.workers.dev/"
UA = "Timetable audit (limited checks)"
TIMEOUT = 18


def rail(data, headers):
    if not isinstance(data, dict) or data.get("type") != "ok" or not isinstance(data.get("data"), list):
        raise ValueError("invalid Trainiac board or journey schema")
    state = data.get("live_data", {}).get("type", "unknown")
    generated = dt.datetime.fromisoformat(data["generated_at"].replace("Z", "+00:00"))
    now = email.utils.parsedate_to_datetime(headers["Date"]) if headers.get("Date") else dt.datetime.now(dt.timezone.utc)
    if abs((now - generated).total_seconds()) > 150:
        raise ValueError("Trainiac response is stale")
    count = len(data["data"])
    if state != "arriving":
        return "WARN", f"{count} results; live feed {state}"
    return ("PASS" if count else "INFO"), f"{count} results; live feed arriving"


def items(key=None, empty="INFO", label="results"):
    def check(data, headers):
        values = data if key is None else data.get(key)
        if not isinstance(values, list):
            raise ValueError(f"expected a list{(' at ' + key) if key else ''}")
        return ("PASS" if values else empty), f"{len(values)} {label}"
    return check


def postcode(data, headers):
    p = data.get("result") or {}
    if data.get("status") != 200 or p.get("postcode") != "SW1A 1AA":
        raise ValueError("postcode lookup did not resolve")
    if not isinstance(p.get("latitude"), (float, int)) or not isinstance(p.get("longitude"), (float, int)):
        raise ValueError("postcode has no coordinates")
    return "PASS", "public test postcode resolved"


def capabilities(data, headers):
    if not isinstance(data.get("nextBuses"), bool):
        raise ValueError("missing regional stop prediction capability")
    return ("PASS", "regional stop predictions enabled") if data["nextBuses"] else ("INFO", "regional stop predictions not enabled (known coverage limitation)")


def shell(data, headers):
    if not re.search(r'Tim[’\']s Timetable', data, re.I) or 'transport-engine.js' not in data:
        raise ValueError("unexpected app shell")
    return "PASS", "production HTML available"


def ireland(data, headers):
    features = data.get("features")
    if not isinstance(features, list) or not any(f.get("properties", {}).get("countrycode", "").upper() == "IE" for f in features):
        raise ValueError("Cork lookup did not return an Irish place")
    return "PASS", "Cork found (search, not live transport coverage)"


CHECKS = [
    ("App shell", SITE + "/", shell, False),
    *[(name, PROXY + f"trainiac/v1/departures/{code}?limit=40", rail, True)
      for name, code in [("Norwood Junction", "NWD"), ("Oxford", "OXF"), ("Brighton", "BTN"),
                         ("Birmingham New Street", "BHM"), ("Edinburgh", "EDB")]],
    ("National rail journey", PROXY + "trainiac/v1/journey/NWD/CRW?limit=4&max_changes=3&min_interchange_min=5", rail, True),
    ("London nearby stops", PROXY + "tfl/StopPoint?lat=51.396&lon=-0.076&stopTypes=NaptanPublicBusCoachTram&radius=800&modes=bus", items("stopPoints", "FAIL", "stops"), True),
    ("London bus arrivals", PROXY + "tfl/StopPoint/490010448S/Arrivals", items(label="arrivals"), True),
    ("London mixed journey", PROXY + "tfl/Journey/JourneyResults/51.501,-0.125/to/51.515,-0.141?timeIs=Departing", items("journeys", "WARN", "journeys"), True),
    ("UK postcode", PROXY + "postcodes/postcodes/SW1A%201AA", postcode, True),
    ("International search", PROXY + "photon/api/?q=Cork&limit=5", ireland, True),
    ("Regional bus capabilities", PROXY + "capabilities", capabilities, True),
    ("Belgium rail", "https://api.irail.be/liveboard/?format=json&lang=en&arrdep=departure&id=BE.NMBS.008813003", lambda data, headers: items("departure")(data.get("departures", {}), headers), False),
    ("Swiss transport", "https://transport.opendata.ch/v1/stationboard?station=Z%C3%BCrich%20HB&limit=8", items("stationboard"), False),
]


def probe(check):
    name, url, validate, cors = check
    try:
        req = urllib.request.Request(url, headers={"Origin": SITE, "User-Agent": UA, "Cache-Control": "no-cache"})
        ctx = ssl.create_default_context(cafile=os.environ.get("CODEX_PROXY_CERT"))
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=ctx) as res:
            headers = res.headers
            if cors and headers.get("Access-Control-Allow-Origin") not in (SITE, "*"):
                raise ValueError("production browser origin is not allowed")
            raw = res.read(4_000_001)
            if len(raw) > 4_000_000:
                raise ValueError("response exceeds expected size")
            body = raw.decode("utf-8")
            data = body if validate is shell else json.loads(body)
            status, detail = validate(data, headers)
            return name, status, detail
    except urllib.error.HTTPError as exc:
        # No retry on 429 or 503. Avoid contributing to a provider outage.
        # 403 is not automatically proof of a site outage: the executing network may block access.
        return name, "FAIL", f"HTTP {exc.code}; verify from another network before declaring an outage"
    except Exception as exc:
        return name, "FAIL", str(exc)


def main():
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(probe, CHECKS))
    for name, status, detail in results:
        print(f"{status:4} {name}: {detail}")
    counts = {s: sum(r[1] == s for r in results) for s in ("PASS", "INFO", "WARN", "FAIL")}
    print("Summary:", ", ".join(f"{count} {state}" for state, count in counts.items()))
    return int(bool(counts["FAIL"]))


if __name__ == "__main__":
    raise SystemExit(main())
