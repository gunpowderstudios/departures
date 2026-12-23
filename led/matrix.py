#!/usr/bin/env python3
"""Experimental Tim's Timetable LED client, Great Britain rail only."""
import argparse
import json
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
FONT = json.loads((HERE / "font.json").read_text())
UK = ZoneInfo("Europe/London")
PROXY = "https://tt-proxy.tim-c02.workers.dev/trainiac/"
DIRECT = "https://api.traini.ac/"
DEMO = [("08:42", "London Bridge", "1", "ON TIME"), ("08:46", "West Croydon", "5", "ON TIME"),
        ("08:52", "Highbury & Islington", "1", "08:54"), ("08:53", "Caterham", "6", "CANCEL"),
        ("08:59", "London Victoria", "1", "NO LIVE")]

def clean(value):
    text = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode().upper()
    return "".join(ch if ch in FONT else "?" for ch in text)

def fit(value, n):
    t = clean(value)
    return (t[:n-1] + "." if len(t) > n else t).ljust(n)

def parse_time(value):
    try:
        t = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return t if t.tzinfo else None
    except (TypeError, ValueError):
        return None

def clock(value):
    t = parse_time(value)
    return t.astimezone(UK).strftime("%H:%M") if t else "--:--"

def normalize(body, now):
    if body.get("type") != "ok" or not isinstance(body.get("data"), list):
        raise ValueError("Invalid railway response")
    generated = parse_time(body.get("generated_at"))
    ld = body.get("live_data") or {}
    minor = ld.get("type") == "impaired" and bool(ld.get("feeds")) and all(
        f.get("id") == "vstp" for f in ld["feeds"])
    live = bool(generated and abs((now-generated).total_seconds()) < 150 and
                (ld.get("type") == "arriving" or minor))
    name = (((body.get("request") or {}).get("station") or {}).get("resolution") or {}).get("name")
    out = []
    for row in body["data"]:
        dep = row.get("departs") or {}
        est = dep.get("estimate") or {}
        if not dep or row.get("advertised") is False or est.get("type") == "actual":
            continue
        status = "NO LIVE"
        if live:
            if est.get("type") == "cancelled": status = "CANCEL"
            elif est.get("type") == "delayed_no_estimate": status = "DELAYED"
            elif est.get("type") == "forecast":
                status = "ON TIME" if dep.get("delay_minutes") == 0 else clock(est.get("at"))
                if status == "--:--": status = "NO LIVE"
        plat = row.get("platform") or {}
        # A timetable-only platform must not look confirmed.
        p = str(plat.get("number") or "-") if plat.get("type") == "known" and plat.get("source") != "timetable" else "-"
        dest = (row.get("destination") or {}).get("name") or "Unknown"
        out.append((clock(dep.get("scheduled")), dest, p, status))
    return name, out, live

def fetch_board(station):
    path = "v1/departures/" + station + "?limit=12"
    for base in (PROXY, DIRECT):
        try:
            with urlopen(Request(base+path, headers={"Accept":"application/json","User-Agent":"TimsTimetable-LED/0.1 (personal display)"}), timeout=10) as response:
                return normalize(json.loads(response.read(2_000_000)), datetime.now(timezone.utc))
        except HTTPError as e:
            if e.code == 429: raise
        except (OSError, ValueError, TypeError, KeyError):
            pass
    raise OSError("Departure feed unavailable")

def layout(width, title, now, rows, state, tick=0):
    if width == 64:
        if not rows:
            return [(0,0,fit(state,10)),(0,12,"NO TRAINS" if state in ("LIVE","DEMO") else "TRY AGAIN"),(0,24,now)]
        dep,dest,plat,status = rows[0]
        dest = clean(dest)
        scroll = dest if len(dest)<=10 else (dest+"   "+dest)[tick % (len(dest)+3):][:10]
        return [(0,0,fit(state,10)),(0,8,dep+" "+fit(plat,4)),(0,16,scroll),(0,24,fit(status,10))]
    lines = [(0,0,fit(title,29)),(222,0,now),(0,9,fit(state,12)),
             (0,18,"TIME  "+fit("DESTINATION",23)+" "+fit("PL",3)+" STATUS")]
    for i,(dep,dest,plat,status) in enumerate(rows[:4]):
        lines.append((0,27+i*9,fit(dep,5)+" "+fit(dest,23)+" "+fit(plat,3)+" "+fit(status,8)))
    if not rows: lines.append((0,30,"NO DEPARTURES" if state in ("LIVE","DEMO") else "TRY AGAIN"))
    return lines

def pixels(width,height,lines):
    for x,y,text in lines:
        for i,ch in enumerate(clean(text)):
            for dy,bits in enumerate(FONT.get(ch,FONT["?"])):
                for dx in range(5):
                    px,py = x+i*6+dx,y+dy
                    if px<width and py<height and bits & (16>>dx): yield px,py

def read_config(path):
    cfg = json.loads(Path(path).read_text())
    station = str(cfg.get("station","")).upper()
    if not re.fullmatch("[A-Z]{3}",station): raise ValueError("Use a three-letter GB station code")
    size = cfg.get("size","wide")
    if size not in ("wide","mini"): raise ValueError("size must be wide or mini")
    brightness = int(cfg.get("brightness",35))
    if not 1<=brightness<=100: raise ValueError("brightness must be 1–100")
    return station,size,brightness

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config",default=str(HERE/"config.json"))
    parser.add_argument("--demo",action="store_true",help="Use labelled sample times without network")
    parser.add_argument("--preview",action="store_true",help="Print a text preview without GPIO")
    parser.add_argument("--mapping",default="adafruit-hat",choices=["adafruit-hat","adafruit-hat-pwm","regular"])
    parser.add_argument("--slowdown",type=int,default=4,choices=range(0,11))
    args=parser.parse_args()
    station,size,brightness=read_config(args.config)
    width,height=(256,64) if size=="wide" else (64,32)
    if not args.preview:
        from rgbmatrix import RGBMatrix, RGBMatrixOptions
        from PIL import Image
        opt=RGBMatrixOptions()
        opt.hardware_mapping=args.mapping
        opt.rows=height
        opt.cols=64
        opt.chain_length=width//64
        opt.parallel=1
        opt.gpio_slowdown=args.slowdown
        opt.brightness=brightness
        matrix=RGBMatrix(options=opt)
    title=station
    rows=[]
    live=False
    state="DEMO" if args.demo else "CONNECT"
    next_fetch=0
    tick=0
    try:
        while True:
            now=datetime.now(UK)
            if time.monotonic()>=next_fetch:
                next_fetch=time.monotonic()+60
                try:
                    if args.demo: title,rows,state="Norwood Junction",DEMO,"DEMO"
                    else:
                        name,rows,live=fetch_board(station)
                        title=name or station
                        state="LIVE" if live else "NO LIVE"
                except (OSError,ValueError,TypeError,KeyError) as e:
                    # Don't show cached departure times as if they were current.
                    rows=[]
                    state="OFFLINE"
                    print(str(e),file=sys.stderr)
                    if isinstance(e,HTTPError) and e.code==429:
                        try: next_fetch=time.monotonic()+max(60,min(3600,int(e.headers.get("Retry-After",120))))
                        except ValueError: next_fetch=time.monotonic()+120
            lines=layout(width,title,now.strftime("%H:%M"),rows,state,tick)
            if args.preview:
                print("\n".join(t for _,_,t in lines))
                return
            matrix.brightness=min(brightness,8) if now.hour>=21 or now.hour<6 else brightness
            image=Image.new("RGB",(width,height))
            for x,y in pixels(width,height,lines): image.putpixel((x,y),(128,255,72))
            matrix.SetImage(image)
            tick+=1
            time.sleep(0.4 if size=="mini" else 1)
    except KeyboardInterrupt:
        pass
    finally:
        if not args.preview: matrix.Clear()

if __name__=="__main__":
    main()
