#!/usr/bin/env python3
"""초경량 기상청(KMA) 공공데이터포털 캐시 프록시 (표준 라이브러리만 사용).

환경 변수:
  - KMA_API_KEY: data.go.kr 기상청_단기예보 조회서비스 인증키 (Encoding/Decoding 모두 자동 처리)
  - PORT: 기본 5000
"""
import datetime as dt
import json
import math
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KST = dt.timezone(dt.timedelta(hours=9))
API_BASE = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0"
CACHE_TTL_SEC = 600
MAX_CACHE_ENTRIES = 200
CACHE = {}

# 기상청 LCC DFS 격자 변환 공식 (공식 파라미터)
RE = 6371.00877
GRID = 5.0
SLAT1 = 30.0
SLAT2 = 60.0
OLON = 126.0
OLAT = 38.0
XO = 43
YO = 136


def latlon_to_grid(lat: float, lon: float):
    degrad = math.pi / 180.0
    re_ = RE / GRID
    slat1 = SLAT1 * degrad
    slat2 = SLAT2 * degrad
    olon = OLON * degrad
    olat = OLAT * degrad
    sn = math.tan(math.pi * 0.25 + slat2 * 0.5) / math.tan(math.pi * 0.25 + slat1 * 0.5)
    sn = math.log(math.cos(slat1) / math.cos(slat2)) / math.log(sn)
    sf = math.tan(math.pi * 0.25 + slat1 * 0.5)
    sf = (sf ** sn) * math.cos(slat1) / sn
    ro = math.tan(math.pi * 0.25 + olat * 0.5)
    ro = re_ * sf / (ro ** sn)

    ra = math.tan(math.pi * 0.25 + lat * degrad * 0.5)
    ra = re_ * sf / (ra ** sn)
    theta = lon * degrad - olon
    if theta > math.pi:
        theta -= 2.0 * math.pi
    if theta < -math.pi:
        theta += 2.0 * math.pi
    theta *= sn
    nx = int(math.floor(ra * math.sin(theta) + XO + 0.5))
    ny = int(math.floor(ro - ra * math.cos(theta) + YO + 0.5))
    return nx, ny


def normalize_key(raw: str) -> str:
    raw = (raw or "").strip()
    if not raw:
        return ""
    return urllib.parse.unquote(raw)


def parse_kma_amount(val: str) -> float:
    """KMA PCP/SNO 문자열 파싱 ('강수없음', '1mm 미만', '2.5mm', '30.0~50.0mm', '5.0cm 이상')."""
    if val is None:
        return 0.0
    s = str(val).strip()
    if not s or "없음" in s:
        return 0.0
    if "미만" in s:
        nums = re.findall(r"[\d.]+", s)
        return round(float(nums[0]) * 0.5, 2) if nums else 0.3
    if "~" in s:
        nums = re.findall(r"[\d.]+", s)
        if len(nums) >= 2:
            return round((float(nums[0]) + float(nums[1])) / 2.0, 2)
    nums = re.findall(r"[\d.]+", s)
    return round(float(nums[0]), 2) if nums else 0.0


def pick_ncst_base(now_kst: dt.datetime):
    target = now_kst if now_kst.minute >= 40 else (now_kst - dt.timedelta(hours=1))
    return target.strftime("%Y%m%d"), target.strftime("%H00")


def pick_vilage_base(now_kst: dt.datetime):
    base_hours = [2, 5, 8, 11, 14, 17, 20, 23]
    adjusted = now_kst - dt.timedelta(minutes=15)
    candidates = [h for h in base_hours if h <= adjusted.hour]
    if candidates:
        base_dt = adjusted.replace(hour=candidates[-1], minute=0, second=0, microsecond=0)
    else:
        prev = adjusted - dt.timedelta(days=1)
        base_dt = prev.replace(hour=23, minute=0, second=0, microsecond=0)
    return base_dt.strftime("%Y%m%d"), base_dt.strftime("%H00")


def fetch_kma_json(op: str, key: str, params: dict):
    all_params = {
        "serviceKey": key,
        "dataType": "JSON",
        "numOfRows": str(params.pop("numOfRows", 1000)),
        "pageNo": "1",
    }
    all_params.update({k: str(v) for k, v in params.items()})
    # serviceKey는 이중 인코딩 방지를 위해 unquote 후 1회 quote
    encoded = urllib.parse.urlencode(all_params, quote_via=urllib.parse.quote)
    url = f"{API_BASE}/{op}?{encoded}"
    req = urllib.request.Request(url, headers={"User-Agent": "WeatherLab-KMA-Proxy/1.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        payload = json.load(resp)
    header = payload.get("response", {}).get("header", {})
    if header.get("resultCode") != "00":
        raise RuntimeError(f"KMA {op} error {header.get('resultCode')}: {header.get('resultMsg')}")
    return payload.get("response", {}).get("body", {}).get("items", {}).get("item", [])


def fetch_kma_bundle(lat: float, lon: float, api_key: str):
    nx, ny = latlon_to_grid(lat, lon)
    cache_key = (nx, ny)
    now_ts = time.time()
    cached = CACHE.get(cache_key)
    if cached and (now_ts - cached["ts"]) < CACHE_TTL_SEC:
        return cached["data"]

    now_kst = dt.datetime.now(KST)
    n_date, n_time = pick_ncst_base(now_kst)
    v_date, v_time = pick_vilage_base(now_kst)

    ncst_items = fetch_kma_json("getUltraSrtNcst", api_key, {
        "base_date": n_date, "base_time": n_time, "nx": nx, "ny": ny, "numOfRows": 20
    })
    current = {"base_date": n_date, "base_time": n_time}
    for it in ncst_items:
        cat = it.get("category")
        val = it.get("obsrValue")
        try:
            if cat == "T1H":
                current["temperature"] = float(val)
            elif cat == "REH":
                current["humidity"] = float(val)
            elif cat == "RN1":
                current["precipitation"] = parse_kma_amount(val)
            elif cat == "WSD":
                current["wind_speed_ms"] = float(val)
            elif cat == "VEC":
                current["wind_direction"] = float(val)
            elif cat == "PTY":
                current["pty"] = int(float(val))
        except (TypeError, ValueError):
            pass

    fcst_items = fetch_kma_json("getVilageFcst", api_key, {
        "base_date": v_date, "base_time": v_time, "nx": nx, "ny": ny, "numOfRows": 1000
    })
    hourly_map = {}
    for it in fcst_items:
        fdate = it.get("fcstDate", "")
        ftime = it.get("fcstTime", "")
        if len(fdate) != 8 or len(ftime) != 4:
            continue
        iso = f"{fdate[0:4]}-{fdate[4:6]}-{fdate[6:8]}T{ftime[0:2]}:{ftime[2:4]}"
        row = hourly_map.setdefault(iso, {"time": iso})
        cat = it.get("category")
        val = it.get("fcstValue")
        try:
            if cat == "TMP":
                row["temperature"] = float(val)
            elif cat == "POP":
                row["precipitation_probability"] = int(float(val))
            elif cat == "PCP":
                row["precipitation"] = parse_kma_amount(val)
                row["precipitation_raw"] = str(val)
            elif cat == "SNO":
                row["snowfall"] = parse_kma_amount(val)
                row["snowfall_raw"] = str(val)
            elif cat == "REH":
                row["humidity"] = float(val)
            elif cat == "WSD":
                row["wind_speed_ms"] = float(val)
            elif cat == "VEC":
                row["wind_direction"] = float(val)
            elif cat == "SKY":
                row["sky"] = int(float(val))
            elif cat == "PTY":
                row["pty"] = int(float(val))
        except (TypeError, ValueError):
            pass

    hourly = [hourly_map[k] for k in sorted(hourly_map.keys())]
    data = {
        "status": "ok",
        "grid": {"nx": nx, "ny": ny},
        "base": {"ncst": f"{n_date} {n_time}", "vilage": f"{v_date} {v_time}"},
        "fetched_at": now_kst.isoformat(),
        "current": current,
        "hourly": hourly,
    }
    if len(CACHE) >= MAX_CACHE_ENTRIES:
        oldest_k = min(CACHE, key=lambda k: CACHE[k]["ts"])
        CACHE.pop(oldest_k, None)
    CACHE[cache_key] = {"ts": now_ts, "data": data}
    return data


class Handler(BaseHTTPRequestHandler):
    def send_json(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "public, max-age=300")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/health":
            has_key = bool(normalize_key(os.environ.get("KMA_API_KEY", "")))
            return self.send_json(200, {"status": "ok", "kma_configured": has_key})

        if parsed.path != "/api/kma":
            return self.send_json(404, {"status": "not_found"})

        api_key = normalize_key(os.environ.get("KMA_API_KEY", ""))
        if not api_key:
            return self.send_json(200, {"status": "no_key", "message": "KMA_API_KEY not configured"})

        qs = urllib.parse.parse_qs(parsed.query)
        try:
            lat = float(qs.get("lat", [""])[0])
            lon = float(qs.get("lon", [""])[0])
        except ValueError:
            return self.send_json(400, {"status": "bad_request", "message": "lat and lon must be numbers"})

        if not (32.5 <= lat <= 39.5 and 124.0 <= lon <= 132.5):
            return self.send_json(200, {"status": "out_of_korea"})

        try:
            bundle = fetch_kma_bundle(lat, lon, api_key)
            return self.send_json(200, bundle)
        except Exception as e:
            return self.send_json(502, {"status": "error", "message": f"{type(e).__name__}: {e}"})

    def log_message(self, fmt, *args):
        # 요청 로그만 간결히 남김 (API 키는 절대 로깅하지 않음)
        print(f"[kma-proxy] {self.address_string()} {fmt % args}", flush=True)


def main():
    port = int(os.environ.get("PORT", "5000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"[kma-proxy] listening on :{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
