/* =====================================================================
 * Weather Lab — Open-Meteo + RainViewer + Leaflet + Chart.js
 * ===================================================================== */

const DEFAULT_CITIES = [
  { name: '서울', admin1: '서울특별시', country: '대한민국', latitude: 37.5665, longitude: 126.978 },
  { name: '부산', admin1: '부산광역시', country: '대한민국', latitude: 35.1796, longitude: 129.0756 },
  { name: '제주', admin1: '제주특별자치도', country: '대한민국', latitude: 33.4996, longitude: 126.5312 },
  { name: '도쿄', admin1: '도쿄도', country: '일본', latitude: 35.6762, longitude: 139.6503 },
];

const WMO_MAP = {
  0:  { text: '맑음', icon: '☀️', nightIcon: '🌙', theme: 'clear' },
  1:  { text: '대체로 맑음', icon: '🌤️', nightIcon: '🌙', theme: 'clear' },
  2:  { text: '구름 조금', icon: '⛅', nightIcon: '☁️', theme: 'cloudy' },
  3:  { text: '흐림', icon: '☁️', nightIcon: '☁️', theme: 'cloudy' },
  45: { text: '안개', icon: '🌫️', nightIcon: '🌫️', theme: 'cloudy' },
  48: { text: '서리 안개', icon: '🌫️', nightIcon: '🌫️', theme: 'cloudy' },
  51: { text: '약한 이슬비', icon: '🌦️', nightIcon: '🌧️', theme: 'rain' },
  53: { text: '이슬비', icon: '🌦️', nightIcon: '🌧️', theme: 'rain' },
  55: { text: '강한 이슬비', icon: '🌧️', nightIcon: '🌧️', theme: 'rain' },
  56: { text: '약한 어는 비', icon: '🌧️', nightIcon: '🌧️', theme: 'snow' },
  57: { text: '강한 어는 비', icon: '🌧️', nightIcon: '🌧️', theme: 'snow' },
  61: { text: '약한 비', icon: '🌦️', nightIcon: '🌧️', theme: 'rain' },
  63: { text: '비', icon: '🌧️', nightIcon: '🌧️', theme: 'rain' },
  65: { text: '강한 비', icon: '⛈️', nightIcon: '⛈️', theme: 'rain' },
  66: { text: '약한 우빙', icon: '🌨️', nightIcon: '🌨️', theme: 'snow' },
  67: { text: '강한 우빙', icon: '🌨️', nightIcon: '🌨️', theme: 'snow' },
  71: { text: '약한 눈', icon: '🌨️', nightIcon: '🌨️', theme: 'snow' },
  73: { text: '눈', icon: '❄️', nightIcon: '❄️', theme: 'snow' },
  75: { text: '강한 눈', icon: '❄️', nightIcon: '❄️', theme: 'snow' },
  77: { text: '싸라기눈', icon: '🌨️', nightIcon: '🌨️', theme: 'snow' },
  80: { text: '약한 소나기', icon: '🌦️', nightIcon: '🌧️', theme: 'rain' },
  81: { text: '소나기', icon: '🌧️', nightIcon: '🌧️', theme: 'rain' },
  82: { text: '강한 소나기', icon: '⛈️', nightIcon: '⛈️', theme: 'rain' },
  85: { text: '약한 눈 소나기', icon: '🌨️', nightIcon: '🌨️', theme: 'snow' },
  86: { text: '강한 눈 소나기', icon: '❄️', nightIcon: '❄️', theme: 'snow' },
  95: { text: '뇌우', icon: '⛈️', nightIcon: '⛈️', theme: 'rain' },
  96: { text: '우박을 동반한 뇌우', icon: '⛈️', nightIcon: '⛈️', theme: 'rain' },
  99: { text: '강한 우박 뇌우', icon: '⛈️', nightIcon: '⛈️', theme: 'rain' },
};

const STORAGE_KEYS = {
  watchlist: 'weather_lab_watchlist_v1',
  prefs: 'weather_lab_prefs_v1',
  active: 'weather_lab_active_v1',
};

const OM_MODELS = [
  { id: 'ecmwf_ifs025', label: 'ECMWF', desc: '유럽 중기예보센터', weight: 0.35, weightWithKma: 0.20 },
  { id: 'gfs_seamless', label: 'GFS', desc: '미국 NOAA', weight: 0.30, weightWithKma: 0.15 },
  { id: 'jma_seamless', label: 'JMA', desc: '일본 기상청', weight: 0.20, weightWithKma: 0.12 },
  { id: 'icon_seamless', label: 'ICON', desc: '독일 기상청', weight: 0.15, weightWithKma: 0.08 },
];

const state = {
  activeCity: null,
  watchlist: [],
  prefs: { tempUnit: 'C', windUnit: 'ms' },
  hourRange: 24,
  dayRange: 7,
  chartMode: 'temp',
  basemap: 'dark',
  activeModel: 'ensemble',
  rawForecast: null,
  kmaData: null,
  forecast: null,
  airQuality: null,
  watchlistSummary: new Map(),
  charts: { hourly: null, daily: null, aqi: null },
  map: null,
  baseLayers: [],
  marker: null,
  radarData: null,
  radarFrames: [],
  radarLayers: [],
  radarIndex: 0,
  radarPlaying: false,
  radarTimer: null,
};

const $ = (id) => document.getElementById(id);

function cityKey(c) {
  return `${Number(c.latitude).toFixed(2)},${Number(c.longitude).toFixed(2)}`;
}

function getWMO(code, isDay = 1) {
  const entry = WMO_MAP[code] || { text: '알 수 없음', icon: '🌡️', nightIcon: '🌡️', theme: 'cloudy' };
  return {
    text: entry.text,
    icon: isDay ? entry.icon : entry.nightIcon,
    theme: entry.theme,
  };
}

function fmtTemp(c, withUnit = false) {
  if (c == null || Number.isNaN(c)) return '--°';
  const val = state.prefs.tempUnit === 'F' ? c * 9 / 5 + 32 : c;
  return `${Math.round(val)}°${withUnit ? state.prefs.tempUnit : ''}`;
}

function rawTemp(c) {
  if (c == null || Number.isNaN(c)) return null;
  return state.prefs.tempUnit === 'F' ? +(c * 9 / 5 + 32).toFixed(1) : +c.toFixed(1);
}

function fmtWind(kmh) {
  if (kmh == null || Number.isNaN(kmh)) return '--';
  if (state.prefs.windUnit === 'ms') {
    return `${(kmh / 3.6).toFixed(1)} m/s`;
  }
  return `${kmh.toFixed(1)} km/h`;
}

function rawWind(kmh) {
  if (kmh == null || Number.isNaN(kmh)) return null;
  return state.prefs.windUnit === 'ms' ? +(kmh / 3.6).toFixed(1) : +kmh.toFixed(1);
}

function windUnitLabel() {
  return state.prefs.windUnit === 'ms' ? 'm/s' : 'km/h';
}

function degToDir(deg) {
  if (deg == null || Number.isNaN(deg)) return '--';
  const dirs = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  return dirs[Math.round(deg / 45) % 8];
}

function uvLevelInfo(uv) {
  if (uv == null) return { label: '--', pct: 0 };
  if (uv < 3) return { label: '낮음 (안심)', pct: Math.min(uv / 11 * 100, 100) };
  if (uv < 6) return { label: '보통 (선크림 권장)', pct: Math.min(uv / 11 * 100, 100) };
  if (uv < 8) return { label: '높음 (모자·선글라스)', pct: Math.min(uv / 11 * 100, 100) };
  if (uv < 11) return { label: '매우 높음 (외출 주의)', pct: Math.min(uv / 11 * 100, 100) };
  return { label: '위험 (야외 자제)', pct: 100 };
}

function aqiInfo(aqi) {
  if (aqi == null) return { label: '정보 없음', desc: '대기질 데이터를 불러오지 못했습니다.', color: '#94a3b8' };
  if (aqi <= 50) return { label: '좋음', desc: '깨끗한 대기 상태입니다. 야외 활동에 적합합니다.', color: '#34d399' };
  if (aqi <= 100) return { label: '보통', desc: '대체로 무난하지만 민감군은 장시간 야외 활동에 유의하세요.', color: '#facc15' };
  if (aqi <= 150) return { label: '민감군 나쁨', desc: '호흡기 민감군은 야외 활동을 줄이고 마스크 착용을 권장합니다.', color: '#fb923c' };
  if (aqi <= 200) return { label: '나쁨', desc: '실외 활동을 자제하고 KF94 마스크를 착용하세요.', color: '#f87171' };
  return { label: '매우 나쁨', desc: '가급적 실내에 머물며 공기청정기를 가동하세요.', color: '#c084fc' };
}

function fmtCoord(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
}

function showBanner(msg) {
  const el = $('statusBanner');
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function loadStorage() {
  try {
    const prefs = JSON.parse(localStorage.getItem(STORAGE_KEYS.prefs) || 'null');
    if (prefs && (prefs.tempUnit === 'C' || prefs.tempUnit === 'F')) state.prefs.tempUnit = prefs.tempUnit;
    if (prefs && (prefs.windUnit === 'ms' || prefs.windUnit === 'kmh')) state.prefs.windUnit = prefs.windUnit;
  } catch {}
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.watchlist) || 'null');
    state.watchlist = Array.isArray(list) && list.length ? list : [...DEFAULT_CITIES];
  } catch {
    state.watchlist = [...DEFAULT_CITIES];
  }
  try {
    const active = JSON.parse(localStorage.getItem(STORAGE_KEYS.active) || 'null');
    state.activeCity = active && active.latitude != null ? active : state.watchlist[0];
  } catch {
    state.activeCity = state.watchlist[0];
  }
}

function saveStorage() {
  try {
    localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(state.prefs));
    localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(state.watchlist));
    localStorage.setItem(STORAGE_KEYS.active, JSON.stringify(state.activeCity));
  } catch {}
}

/* ========================= API Fetching ========================= */

async function fetchForecast(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    timezone: 'auto',
    forecast_days: 14,
    models: OM_MODELS.map((m) => m.id).join(','),
    current: [
      'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day',
      'precipitation', 'rain', 'showers', 'snowfall', 'weather_code',
      'cloud_cover', 'pressure_msl', 'surface_pressure',
      'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
    ].join(','),
    hourly: [
      'temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature',
      'precipitation_probability', 'precipitation', 'snowfall', 'snow_depth', 'weather_code',
      'pressure_msl', 'cloud_cover', 'visibility',
      'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
      'uv_index', 'is_day',
    ].join(','),
    daily: [
      'weather_code', 'temperature_2m_max', 'temperature_2m_min',
      'apparent_temperature_max', 'apparent_temperature_min',
      'sunrise', 'sunset', 'uv_index_max',
      'precipitation_sum', 'snowfall_sum', 'precipitation_probability_max',
      'wind_speed_10m_max', 'wind_gusts_10m_max',
    ].join(','),
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(`날씨 API 응답 오류 (${res.status})`);
  return res.json();
}

async function fetchKma(lat, lon) {
  if (location.protocol !== 'https:' && location.protocol !== 'http:') {
    return { status: 'offline_file' };
  }
  try {
    const res = await fetch(`/api/kma?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
    if (!res.ok) return { status: 'unavailable' };
    return await res.json();
  } catch {
    return { status: 'unavailable' };
  }
}

/* ========================= Multi-Model Ensemble & SLR ========================= */

function slrFactor(tempC) {
  if (tempC == null || Number.isNaN(tempC)) return 1.0;
  if (tempC > 1.5) return 0.5;
  if (tempC > 0) return 0.7;
  if (tempC > -2) return 0.9;
  if (tempC > -5) return 1.2;
  if (tempC > -10) return 1.5;
  return 1.8;
}

function estimateSlrSnow(precipMm, modelSnowCm, tempC) {
  const p = Number(precipMm ?? 0);
  const s = Number(modelSnowCm ?? 0);
  if (s <= 0 && (p <= 0 || tempC == null || tempC > 1.0)) return 0;
  if (tempC != null && tempC <= 1.5 && p > 0) {
    return Math.max(s, +(p * slrFactor(tempC)).toFixed(2));
  }
  return +s.toFixed(2);
}

function kmaPtySkyToWmo(sky, pty) {
  if (pty === 3 || pty === 7) return 73;
  if (pty === 2 || pty === 6) return 66;
  if (pty === 1 || pty === 5) return 61;
  if (sky === 4) return 3;
  if (sky === 3) return 2;
  return 0;
}

function isKmaActive() {
  return state.kmaData?.status === 'ok' && Array.isArray(state.kmaData.hourly) && state.kmaData.hourly.length > 0;
}

function getModelArray(section, field, modelId) {
  if (!section) return [];
  return section[`${field}_${modelId}`] || section[field] || [];
}

function buildKmaHourlyIndex() {
  const map = new Map();
  if (!isKmaActive()) return map;
  for (const row of state.kmaData.hourly) {
    if (row.time) map.set(row.time.slice(0, 13), row);
  }
  return map;
}

function weightedAvg(entries) {
  let num = 0;
  let den = 0;
  for (const { val, w } of entries) {
    if (val != null && !Number.isNaN(val) && w > 0) {
      num += val * w;
      den += w;
    }
  }
  return den > 0 ? num / den : null;
}

function buildForecastView() {
  const raw = state.rawForecast;
  if (!raw) return null;

  const mode = state.activeModel;
  const kmaOk = isKmaActive();
  const effectiveMode = (mode === 'kma' && !kmaOk) ? 'ensemble' : mode;
  const kmaMap = buildKmaHourlyIndex();

  const hTimes = raw.hourly.time;
  const hLen = hTimes.length;
  const dTimes = raw.daily.time;
  const dLen = dTimes.length;

  const pickHourlyVal = (field, i, { isSnow = false, isWindMsToKmh = false } = {}) => {
    const tKey = hTimes[i].slice(0, 13);
    const kRow = kmaMap.get(tKey);
    const kVal = (key) => {
      if (!kRow || kRow[key] == null) return null;
      return isWindMsToKmh ? kRow[key] * 3.6 : kRow[key];
    };

    if (effectiveMode === 'kma') {
      if (field === 'temperature_2m') return kVal('temperature') ?? weightedOm(field, i);
      if (field === 'relative_humidity_2m') return kVal('humidity') ?? weightedOm(field, i);
      if (field === 'precipitation_probability') return kVal('precipitation_probability') ?? weightedOm(field, i);
      if (field === 'precipitation') return kVal('precipitation') ?? weightedOm(field, i);
      if (field === 'snowfall') return kVal('snowfall') ?? weightedOm(field, i);
      if (field === 'wind_speed_10m') return kVal('wind_speed_ms') ?? weightedOm(field, i);
      if (field === 'wind_direction_10m') return kVal('wind_direction') ?? weightedOm(field, i);
      if (field === 'weather_code') {
        return (kRow && (kRow.sky != null || kRow.pty != null)) ? kmaPtySkyToWmo(kRow.sky, kRow.pty) : weightedOm(field, i, true);
      }
      return weightedOm(field, i);
    }

    if (effectiveMode !== 'ensemble') {
      const arr = getModelArray(raw.hourly, field, effectiveMode);
      return arr[i] ?? getModelArray(raw.hourly, field, 'ecmwf_ifs025')[i] ?? null;
    }

    const entries = [];
    if (kmaOk && kRow) {
      const kw = 0.45;
      if (field === 'temperature_2m' && kRow.temperature != null) entries.push({ val: kRow.temperature, w: kw });
      else if (field === 'relative_humidity_2m' && kRow.humidity != null) entries.push({ val: kRow.humidity, w: kw });
      else if (field === 'precipitation_probability' && kRow.precipitation_probability != null) entries.push({ val: kRow.precipitation_probability, w: kw });
      else if (field === 'precipitation' && kRow.precipitation != null) entries.push({ val: kRow.precipitation, w: kw });
      else if (field === 'snowfall' && kRow.snowfall != null) entries.push({ val: kRow.snowfall, w: kw });
      else if (field === 'wind_speed_10m' && kRow.wind_speed_ms != null) entries.push({ val: kRow.wind_speed_ms * 3.6, w: kw });
    }
    for (const m of OM_MODELS) {
      const v = getModelArray(raw.hourly, field, m.id)[i];
      if (v != null) entries.push({ val: v, w: kmaOk ? m.weightWithKma : m.weight });
    }
    const avg = weightedAvg(entries);
    if (isSnow && avg != null) return +avg.toFixed(2);
    return avg;
  };

  const weightedOm = (field, i, pickFirst = false) => {
    if (pickFirst) {
      for (const m of OM_MODELS) {
        const v = getModelArray(raw.hourly, field, m.id)[i];
        if (v != null) return v;
      }
      return null;
    }
    const entries = OM_MODELS
      .map((m) => ({ val: getModelArray(raw.hourly, field, m.id)[i], w: m.weight }))
      .filter((e) => e.val != null);
    return weightedAvg(entries);
  };

  const hourly = {
    time: hTimes,
    is_day: getModelArray(raw.hourly, 'is_day', 'ecmwf_ifs025').length
      ? getModelArray(raw.hourly, 'is_day', 'ecmwf_ifs025')
      : hTimes.map((_, i) => raw.current.is_day),
    temperature_2m: [],
    relative_humidity_2m: [],
    dew_point_2m: [],
    apparent_temperature: [],
    precipitation_probability: [],
    precipitation: [],
    snowfall: [],
    snowfall_slr: [],
    snow_depth: [],
    weather_code: [],
    pressure_msl: [],
    cloud_cover: [],
    visibility: [],
    wind_speed_10m: [],
    wind_direction_10m: [],
    wind_gusts_10m: [],
    uv_index: [],
  };

  for (let i = 0; i < hLen; i++) {
    const t = pickHourlyVal('temperature_2m', i);
    const p = pickHourlyVal('precipitation', i);
    const s = pickHourlyVal('snowfall', i, { isSnow: true });
    hourly.temperature_2m.push(t);
    hourly.relative_humidity_2m.push(pickHourlyVal('relative_humidity_2m', i));
    hourly.dew_point_2m.push(pickHourlyVal('dew_point_2m', i));
    hourly.apparent_temperature.push(pickHourlyVal('apparent_temperature', i));
    hourly.precipitation_probability.push(Math.round(pickHourlyVal('precipitation_probability', i) ?? 0));
    hourly.precipitation.push(p != null ? +p.toFixed(2) : 0);
    hourly.snowfall.push(s != null ? +s.toFixed(2) : 0);
    hourly.snowfall_slr.push(effectiveMode === 'kma' ? (s != null ? +s.toFixed(2) : 0) : estimateSlrSnow(p, s, t));
    hourly.snow_depth.push(weightedOm('snow_depth', i));
    hourly.weather_code.push(effectiveMode === 'ensemble'
      ? (weightedOm('weather_code', i, true) ?? raw.current.weather_code)
      : (pickHourlyVal('weather_code', i) ?? raw.current.weather_code));
    hourly.pressure_msl.push(weightedOm('pressure_msl', i));
    hourly.cloud_cover.push(weightedOm('cloud_cover', i));
    hourly.visibility.push(weightedOm('visibility', i));
    hourly.wind_speed_10m.push(pickHourlyVal('wind_speed_10m', i, { isWindMsToKmh: true }));
    hourly.wind_direction_10m.push(weightedOm('wind_direction_10m', i));
    hourly.wind_gusts_10m.push(weightedOm('wind_gusts_10m', i));
    hourly.uv_index.push(weightedOm('uv_index', i) ?? 0);
  }

  const pickDaily = (field, i) => {
    if (effectiveMode !== 'ensemble' && effectiveMode !== 'kma') {
      return getModelArray(raw.daily, field, effectiveMode)[i] ?? getModelArray(raw.daily, field, 'ecmwf_ifs025')[i] ?? null;
    }
    const entries = OM_MODELS
      .map((m) => ({ val: getModelArray(raw.daily, field, m.id)[i], w: m.weight }))
      .filter((e) => e.val != null);
    return weightedAvg(entries);
  };

  const daily = {
    time: dTimes,
    weather_code: dTimes.map((_, i) => (effectiveMode !== 'ensemble' && effectiveMode !== 'kma'
      ? getModelArray(raw.daily, 'weather_code', effectiveMode)[i]
      : getModelArray(raw.daily, 'weather_code', 'ecmwf_ifs025')[i]) ?? 0),
    temperature_2m_max: dTimes.map((_, i) => pickDaily('temperature_2m_max', i)),
    temperature_2m_min: dTimes.map((_, i) => pickDaily('temperature_2m_min', i)),
    apparent_temperature_max: dTimes.map((_, i) => pickDaily('apparent_temperature_max', i)),
    apparent_temperature_min: dTimes.map((_, i) => pickDaily('apparent_temperature_min', i)),
    sunrise: getModelArray(raw.daily, 'sunrise', 'ecmwf_ifs025'),
    sunset: getModelArray(raw.daily, 'sunset', 'ecmwf_ifs025'),
    uv_index_max: dTimes.map((_, i) => pickDaily('uv_index_max', i)),
    precipitation_sum: dTimes.map((_, i) => pickDaily('precipitation_sum', i) ?? 0),
    snowfall_sum: dTimes.map((_, i) => pickDaily('snowfall_sum', i) ?? 0),
    precipitation_probability_max: dTimes.map((_, i) => Math.round(pickDaily('precipitation_probability_max', i) ?? 0)),
    wind_speed_10m_max: dTimes.map((_, i) => pickDaily('wind_speed_10m_max', i)),
    wind_gusts_10m_max: dTimes.map((_, i) => pickDaily('wind_gusts_10m_max', i)),
  };

  const hIdx = findCurrentHourIndex(hTimes, raw.current.time);
  const current = { ...raw.current };
  if (effectiveMode === 'kma' && kmaOk && state.kmaData.current) {
    const kc = state.kmaData.current;
    if (kc.temperature != null) current.temperature_2m = kc.temperature;
    if (kc.humidity != null) current.relative_humidity_2m = kc.humidity;
    if (kc.precipitation != null) current.precipitation = kc.precipitation;
    if (kc.wind_speed_ms != null) current.wind_speed_10m = kc.wind_speed_ms * 3.6;
    if (kc.wind_direction != null) current.wind_direction_10m = kc.wind_direction;
  } else if (effectiveMode === 'ensemble' && kmaOk && state.kmaData.current) {
    const kc = state.kmaData.current;
    if (kc.temperature != null) current.temperature_2m = +(kc.temperature * 0.55 + current.temperature_2m * 0.45).toFixed(1);
    if (kc.humidity != null) current.relative_humidity_2m = Math.round(kc.humidity * 0.55 + current.relative_humidity_2m * 0.45);
    if (kc.precipitation != null && kc.precipitation > current.precipitation) current.precipitation = kc.precipitation;
  } else if (effectiveMode !== 'ensemble') {
    if (hourly.temperature_2m[hIdx] != null) current.temperature_2m = hourly.temperature_2m[hIdx];
    if (hourly.precipitation[hIdx] != null) current.precipitation = hourly.precipitation[hIdx];
    if (hourly.snowfall[hIdx] != null) current.snowfall = hourly.snowfall[hIdx];
    if (hourly.relative_humidity_2m[hIdx] != null) current.relative_humidity_2m = hourly.relative_humidity_2m[hIdx];
    if (hourly.wind_speed_10m[hIdx] != null) current.wind_speed_10m = hourly.wind_speed_10m[hIdx];
  }

  return { timezone: raw.timezone, current, hourly, daily, _mode: effectiveMode };
}

function renderEnsemblePanel() {
  const raw = state.rawForecast;
  if (!raw) return;

  const kmaOk = isKmaActive();
  const badge = $('kmaStatusBadge');
  const kmaBtn = document.querySelector('[data-model="kma"]');
  if (kmaBtn) kmaBtn.disabled = !kmaOk;

  if (kmaOk) {
    badge.textContent = '기상청 + 4모델 연동 중';
    badge.style.background = 'rgba(52, 211, 153, 0.2)';
    badge.style.color = '#34d399';
    badge.style.border = '1px solid rgba(52, 211, 153, 0.45)';
    $('ensembleSubtitle').textContent = `기상청 실황/단기(45%) · ECMWF(20%) · GFS(15%) · JMA(12%) · ICON(8%) 가중 병합`;
  } else if (state.kmaData?.status === 'out_of_korea') {
    badge.textContent = '해외 지역 (4모델 앙상블)';
    badge.style.background = 'rgba(56, 189, 248, 0.18)';
    badge.style.color = '#7dd3fc';
    badge.style.border = '1px solid rgba(56, 189, 248, 0.4)';
    $('ensembleSubtitle').textContent = 'ECMWF(35%) · GFS(30%) · JMA(20%) · ICON(15%) 가중 병합 + SLR 적설 보정';
  } else if (state.kmaData?.status === 'no_key') {
    badge.textContent = '기상청 키 미설정 · 4모델 활성';
    badge.style.background = 'rgba(250, 204, 21, 0.18)';
    badge.style.color = '#facc15';
    badge.style.border = '1px solid rgba(250, 204, 21, 0.45)';
    $('ensembleSubtitle').textContent = 'ECMWF(35%) · GFS(30%) · JMA(20%) · ICON(15%) 가중 병합 · KMA_API_KEY 등록 시 기상청 자동 결합';
  } else {
    badge.textContent = '4모델 앙상블 활성';
    badge.style.background = 'rgba(56, 189, 248, 0.18)';
    badge.style.color = '#7dd3fc';
    badge.style.border = '1px solid rgba(56, 189, 248, 0.4)';
    $('ensembleSubtitle').textContent = 'ECMWF(35%) · GFS(30%) · JMA(20%) · ICON(15%) 가중 병합 + SLR 적설 보정';
  }

  document.querySelectorAll('[data-model]').forEach((b) => {
    b.classList.toggle('active', b.dataset.model === (state.activeModel === 'kma' && !kmaOk ? 'ensemble' : state.activeModel));
  });

  const hTimes = raw.hourly.time;
  const start = findCurrentHourIndex(hTimes, raw.current.time);
  const end = Math.min(start + 24, hTimes.length);
  const kmaMap = buildKmaHourlyIndex();

  const stats = [];
  if (kmaOk) {
    let pSum = 0; let sSum = 0;
    for (let i = start; i < end; i++) {
      const r = kmaMap.get(hTimes[i].slice(0, 13));
      if (r) {
        pSum += r.precipitation ?? 0;
        sSum += r.snowfall ?? 0;
      }
    }
    stats.push({
      id: 'kma', label: '기상청 (KMA)', weight: '45%', active: true,
      temp: state.kmaData.current?.temperature ?? kmaMap.get(hTimes[start].slice(0, 13))?.temperature,
      precip24: pSum, snow24: sSum, snowSlr24: sSum,
      note: '실황/동네 신적설',
    });
  } else {
    stats.push({
      id: 'kma', label: '기상청 (KMA)', weight: '대기', active: false,
      temp: null, precip24: 0, snow24: 0, snowSlr24: 0,
      note: state.kmaData?.status === 'out_of_korea' ? '한국 외 지역' : 'API 키 등록 대기',
    });
  }

  let wetModels = 0;
  let totalModels = 0;
  const pTotals = [];
  const sTotals = [];
  const slrTotals = [];

  for (const m of OM_MODELS) {
    const tArr = getModelArray(raw.hourly, 'temperature_2m', m.id);
    const pArr = getModelArray(raw.hourly, 'precipitation', m.id);
    const sArr = getModelArray(raw.hourly, 'snowfall', m.id);
    let pSum = 0; let sSum = 0; let slrSum = 0; let hasAny = false;
    for (let i = start; i < end; i++) {
      if (tArr[i] != null) hasAny = true;
      const p = pArr[i] ?? 0;
      const s = sArr[i] ?? 0;
      pSum += p;
      sSum += s;
      slrSum += estimateSlrSnow(p, s, tArr[i]);
    }
    if (hasAny) {
      totalModels++;
      if (pSum >= 0.2 || sSum >= 0.1) wetModels++;
      pTotals.push(pSum);
      sTotals.push(sSum);
      slrTotals.push(slrSum);
    }
    stats.push({
      id: m.id,
      label: m.label,
      weight: `${Math.round((kmaOk ? m.weightWithKma : m.weight) * 100)}%`,
      active: hasAny,
      temp: tArr[start],
      precip24: pSum,
      snow24: sSum,
      snowSlr24: slrSum,
      note: m.desc,
    });
  }

  if (kmaOk) {
    const ks = stats[0];
    totalModels++;
    if (ks.precip24 >= 0.2 || ks.snow24 >= 0.1) wetModels++;
    pTotals.push(ks.precip24);
    sTotals.push(ks.snow24);
    slrTotals.push(ks.snowSlr24);
  }

  $('ensConsensus').textContent = totalModels ? `${totalModels}개 중 ${wetModels}개 강수·눈 예상` : '--';
  $('ensPrecipRange').textContent = pTotals.length
    ? `${Math.min(...pTotals).toFixed(1)} ~ ${Math.max(...pTotals).toFixed(1)} mm`
    : '--';
  $('ensSnowRange').textContent = sTotals.length
    ? `${Math.min(...sTotals).toFixed(1)}~${Math.max(...sTotals).toFixed(1)}cm → ${Math.min(...slrTotals).toFixed(1)}~${Math.max(...slrTotals).toFixed(1)}cm`
    : '--';

  const activeMode = state.activeModel === 'kma' && !kmaOk ? 'ensemble' : state.activeModel;
  $('modelCardsGrid').innerHTML = stats.map((st) => `
    <div class="model-tile ${st.active ? '' : 'inactive'} ${activeMode === st.id ? 'active' : ''}" data-tile-model="${st.id}">
      <div class="model-tile-head">
        <span class="model-name">${st.label}</span>
        <span class="model-weight">${st.weight}</span>
      </div>
      <div class="model-temp">${st.active && st.temp != null ? fmtTemp(st.temp) : '--°'}</div>
      <div class="model-meta">${st.note}</div>
      ${st.active ? `
        <div class="model-meta">24h 강수 <strong>${st.precip24.toFixed(1)}mm</strong></div>
        <div class="model-meta">적설 ${st.snow24.toFixed(1)}cm · <span class="model-slr">SLR ${st.snowSlr24.toFixed(1)}cm</span></div>
      ` : ''}
    </div>
  `).join('');

  $('modelCardsGrid').querySelectorAll('[data-tile-model]').forEach((tile) => {
    tile.addEventListener('click', () => {
      const mId = tile.dataset.tileModel;
      if (mId === 'kma' && !kmaOk) return;
      state.activeModel = state.activeModel === mId ? 'ensemble' : mId;
      applyActiveModel();
    });
  });
}

function applyActiveModel() {
  state.forecast = buildForecastView();
  renderEnsemblePanel();
  renderHeroAndMetrics();
  renderHourlyChart();
  renderDaily();
}

async function fetchAirQuality(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    timezone: 'auto',
    current: ['us_aqi', 'european_aqi', 'pm10', 'pm2_5', 'carbon_monoxide', 'nitrogen_dioxide', 'sulphur_dioxide', 'ozone'].join(','),
    hourly: ['us_aqi', 'pm10', 'pm2_5'].join(','),
    forecast_days: 2,
  });
  const res = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${params}`);
  if (!res.ok) throw new Error(`대기질 API 응답 오류 (${res.status})`);
  return res.json();
}

const searchCache = new Map();
let searchAbortController = null;

function isPlaceLikeNominatim(item) {
  const cat = item.category || '';
  const type = item.type || '';
  const addrType = item.addresstype || '';
  if (cat === 'boundary' && (type === 'administrative' || type === 'legal' || addrType === 'legal' || addrType === 'suburb' || addrType === 'city')) {
    return true;
  }
  if (cat === 'place') {
    return !['islet', 'island', 'locality'].includes(type);
  }
  return ['city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood', 'borough', 'city_district', 'county', 'province', 'state', 'legal'].includes(addrType);
}

function nominatimScore(item, query) {
  let score = 0;
  const name = (item.name || '').trim();
  const q = query.trim();
  const addrType = item.addresstype || '';
  if (name === q) score += 50;
  else if (name.includes(q)) score += 25;
  if (['suburb', 'quarter', 'neighbourhood', 'legal'].includes(addrType)) score += 20;
  else if (['city', 'town', 'village', 'borough', 'city_district'].includes(addrType)) score += 16;
  else if (['province', 'state', 'county'].includes(addrType)) score += 12;
  score += Math.min(10, (item.importance || 0) * 10);
  if (item.address?.country_code === 'kr') score += 8;
  return score;
}

function mapNominatimItem(item) {
  const addr = item.address || {};
  const rawName = (item.name || '').trim() || addr.suburb || addr.quarter || addr.neighbourhood || addr.city || addr.town || addr.village || item.display_name?.split(',')[0]?.trim() || '';
  const parts = [];
  for (const candidate of [addr.province || addr.state, addr.city, addr.borough || addr.city_district || addr.county]) {
    if (candidate && candidate !== rawName && !parts.includes(candidate)) {
      parts.push(candidate);
    }
  }
  return {
    name: rawName,
    admin1: parts.join(' '),
    country: addr.country || '',
    latitude: Number(item.lat),
    longitude: Number(item.lon),
    source: 'osm',
    score: nominatimScore(item, ''),
  };
}

async function fetchNominatim(query, signal) {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    'accept-language': 'ko',
    limit: '10',
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
  if (!res.ok) return [];
  const raw = await res.json();
  if (!Array.isArray(raw)) return [];
  const filtered = raw.filter(isPlaceLikeNominatim);
  return filtered
    .map((item) => ({ ...mapNominatimItem(item), score: nominatimScore(item, query) }))
    .filter((item) => item.name && !Number.isNaN(item.latitude) && !Number.isNaN(item.longitude))
    .sort((a, b) => b.score - a.score);
}

async function fetchOpenMeteoGeo(query, signal) {
  const params = new URLSearchParams({
    name: query,
    count: 8,
    language: 'ko',
    format: 'json',
  });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map((item) => ({
    name: item.name,
    admin1: [item.admin2, item.admin1].filter(Boolean).filter((v) => v !== item.name).join(' '),
    country: item.country || '',
    latitude: Number(item.latitude),
    longitude: Number(item.longitude),
    source: 'om',
  }));
}

function dedupeCities(list) {
  const out = [];
  for (const item of list) {
    const dup = out.some((existing) =>
      (Math.abs(existing.latitude - item.latitude) < 0.025 && Math.abs(existing.longitude - item.longitude) < 0.025) ||
      (existing.name === item.name && existing.admin1 === item.admin1 && existing.country === item.country)
    );
    if (!dup) out.push(item);
  }
  return out.slice(0, 8);
}

async function searchCities(query) {
  const key = query.trim().toLowerCase();
  if (searchCache.has(key)) return searchCache.get(key);

  if (searchAbortController) searchAbortController.abort();
  searchAbortController = new AbortController();
  const { signal } = searchAbortController;

  const hasHangul = /[가-힣]/.test(query);
  let merged = [];

  if (hasHangul) {
    // 한글(특히 동·읍·면·구 단위)은 Nominatim이 압도적으로 정확하므로 우선 병렬 조회 후 Open-Meteo 도시 결과 병합
    const [osmRes, omRes] = await Promise.allSettled([
      fetchNominatim(query, signal),
      fetchOpenMeteoGeo(query, signal),
    ]);
    const osmList = osmRes.status === 'fulfilled' ? osmRes.value : [];
    const omList = omRes.status === 'fulfilled' ? omRes.value : [];
    // 한글로 영문 로마자 결과(Ssangmunsa-dong 등)가 섞이는 경우 Nominatim 한글 항목을 앞에 우선 배치
    merged = dedupeCities([...osmList, ...omList]);
  } else {
    const omList = await fetchOpenMeteoGeo(query, signal).catch(() => []);
    if (omList.length) {
      merged = dedupeCities(omList);
    } else {
      merged = dedupeCities(await fetchNominatim(query, signal).catch(() => []));
    }
  }

  searchCache.set(key, merged);
  return merged;
}

async function fetchWatchlistSummaries() {
  const tasks = state.watchlist.map(async (city) => {
    try {
      const [fc, aq] = await Promise.all([
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}&timezone=auto&forecast_days=1&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max`).then((r) => r.json()),
        fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.latitude}&longitude=${city.longitude}&current=us_aqi,pm2_5`).then((r) => r.json()),
      ]);
      state.watchlistSummary.set(cityKey(city), { fc, aq });
    } catch {
      // 개별 도시 실패는 무시
    }
  });
  await Promise.all(tasks);
  renderWatchlistChips();
  if (!$('compareSection').classList.contains('hidden')) {
    renderCompareTable();
  }
}

/* ========================= Theme & Advice ========================= */

function applyWeatherTheme(code, isDay) {
  const wmo = getWMO(code, isDay);
  const body = document.body;
  body.classList.remove('theme-day-clear', 'theme-day-cloudy', 'theme-rain', 'theme-snow', 'theme-night-clear');
  if (wmo.theme === 'rain') body.classList.add('theme-rain');
  else if (wmo.theme === 'snow') body.classList.add('theme-snow');
  else if (!isDay) body.classList.add('theme-night-clear');
  else if (wmo.theme === 'clear') body.classList.add('theme-day-clear');
  else body.classList.add('theme-day-cloudy');
}

function buildBriefing(cur, daily, curAq, curUv) {
  const parts = [];
  const tags = [];
  const temp = cur.temperature_2m;
  const app = cur.apparent_temperature;
  const pop = daily.precipitation_probability_max?.[0] ?? 0;
  const gust = cur.wind_gusts_10m ?? 0;

  if (temp <= 0) {
    parts.push('영하권 추위가 이어집니다. 방한 아우터와 목도리를 챙기세요.');
    tags.push('🧣 방한 필수');
  } else if (temp <= 8) {
    parts.push('쌀쌀한 기온입니다. 두툼한 코트나 패딩이 어울립니다.');
    tags.push('🧥 패딩/코트');
  } else if (temp <= 17) {
    parts.push('선선한 날씨입니다. 가벼운 겉옷을 겹쳐 입으면 좋습니다.');
    tags.push('🧶 레이어드');
  } else if (temp <= 25) {
    parts.push('활동하기 쾌적한 기온입니다.');
    tags.push('😊 쾌적함');
  } else {
    parts.push('다소 더운 날씨입니다. 수분 섭취에 신경 써 주세요.');
    tags.push('💧 수분 섭취');
  }

  if (Math.abs(app - temp) >= 3) {
    parts.push(`체감온도는 실제 기온보다 ${app < temp ? '낮아 바람이 차갑게' : '높아 더 덥게'} 느껴집니다.`);
  }
  if (pop >= 50) {
    parts.push(`오늘 강수확률이 ${pop}%로 우산을 챙기는 것이 안전합니다.`);
    tags.push('☂️ 우산 챙기기');
  } else if (pop >= 25) {
    tags.push('🌂 소나기 대비');
  }
  if (gust >= 36) tags.push('💨 강풍 주의');
  if (curUv >= 6) tags.push('🧴 자외선 차단');
  if (curAq?.us_aqi > 100) tags.push('😷 마스크 권장');
  else if (curAq?.us_aqi != null && curAq.us_aqi <= 50) tags.push('🌿 공기 쾌적');

  return { text: parts.join(' '), tags };
}

/* ========================= Rendering ========================= */

function findCurrentHourIndex(hourlyTimes, currentTime) {
  if (!hourlyTimes?.length) return 0;
  const target = (currentTime || '').slice(0, 13);
  const idx = hourlyTimes.findIndex((t) => t.startsWith(target));
  return idx >= 0 ? idx : 0;
}

function renderHeroAndMetrics() {
  const fc = state.forecast;
  const aq = state.airQuality;
  if (!fc) return;

  const cur = fc.current;
  const daily = fc.daily;
  const hIdx = findCurrentHourIndex(fc.hourly.time, cur.time);
  const wmo = getWMO(cur.weather_code, cur.is_day);

  applyWeatherTheme(cur.weather_code, cur.is_day);

  const city = state.activeCity;
  $('cityName').textContent = city.name;
  const metaParts = [city.admin1, city.country].filter(Boolean).join(' ');
  $('cityMeta').textContent = `${metaParts ? metaParts + ' · ' : ''}${fmtCoord(city.latitude, city.longitude)} · ${fc.timezone}`;

  $('heroIcon').textContent = wmo.icon;
  $('currentTemp').textContent = fmtTemp(cur.temperature_2m);
  $('currentCondition').textContent = wmo.text;
  $('apparentTemp').textContent = fmtTemp(cur.apparent_temperature);
  $('todayMax').textContent = fmtTemp(daily.temperature_2m_max?.[0]);
  $('todayMin').textContent = fmtTemp(daily.temperature_2m_min?.[0]);
  $('todayPrecipProb').textContent = `${daily.precipitation_probability_max?.[0] ?? 0}%`;

  const curUv = fc.hourly.uv_index?.[hIdx] ?? 0;
  const curDew = fc.hourly.dew_point_2m?.[hIdx];
  const curVis = fc.hourly.visibility?.[hIdx];

  // Briefing
  const brief = buildBriefing(cur, daily, aq?.current, curUv);
  $('weatherBriefing').textContent = brief.text;
  $('adviceTags').innerHTML = brief.tags.map((t) => `<span class="advice-tag">${t}</span>`).join('');

  // Daylight Arc
  renderDaylightArc(daily.sunrise?.[0], daily.sunset?.[0], cur.time);

  // Metrics
  $('metricHumidity').textContent = `${Math.round(cur.relative_humidity_2m)}%`;
  $('metricDewPoint').textContent = fmtTemp(curDew);
  $('barHumidity').style.width = `${Math.min(Math.max(cur.relative_humidity_2m, 0), 100)}%`;

  $('metricWind').textContent = fmtWind(cur.wind_speed_10m);
  $('metricWindDir').textContent = `${degToDir(cur.wind_direction_10m)} (${Math.round(cur.wind_direction_10m ?? 0)}°)`;
  $('metricGust').textContent = fmtWind(cur.wind_gusts_10m);
  $('windArrow').style.transform = `rotate(${(cur.wind_direction_10m ?? 0) + 180}deg)`;
  $('barWind').style.width = `${Math.min((cur.wind_speed_10m ?? 0) / 60 * 100, 100)}%`;

  $('metricPressure').textContent = `${Math.round(cur.pressure_msl ?? 0)} hPa`;
  $('metricSurfacePressure').textContent = `${Math.round(cur.surface_pressure ?? 0)} hPa`;
  const pPct = Math.min(Math.max(((cur.pressure_msl ?? 1013) - 970) / 80 * 100, 5), 100);
  $('barPressure').style.width = `${pPct}%`;

  const uvInfo = uvLevelInfo(curUv);
  $('metricUV').textContent = curUv.toFixed(1);
  $('metricUVLevel').textContent = uvInfo.label;
  $('barUV').style.width = `${uvInfo.pct}%`;

  const visKm = curVis != null ? (curVis / 1000) : null;
  $('metricVisibility').textContent = visKm != null ? `${visKm.toFixed(1)} km` : '--';
  $('metricVisibilityDesc').textContent = visKm == null ? '--' : visKm >= 10 ? '매우 양호' : visKm >= 4 ? '보통' : '시야 제한';
  $('barVisibility').style.width = `${visKm != null ? Math.min(visKm / 25 * 100, 100) : 0}%`;

  $('metricCloud').textContent = `${Math.round(cur.cloud_cover ?? 0)}%`;
  $('metricPrecip').textContent = `${(cur.precipitation ?? 0).toFixed(1)} mm`;
  const curSnowDepthCm = fc.hourly.snow_depth?.[hIdx] != null ? fc.hourly.snow_depth[hIdx] * 100 : null;
  $('metricSnow').textContent = `${(cur.snowfall ?? 0).toFixed(1)} cm`;
  $('metricSnow').title = curSnowDepthCm != null ? `적설 깊이 ${curSnowDepthCm.toFixed(1)} cm` : '';
  $('barCloud').style.width = `${Math.min(Math.max(cur.cloud_cover ?? 0, 0), 100)}%`;

  const nowStr = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  $('lastUpdated').textContent = `마지막 갱신: ${nowStr}`;
  updatePinButton();
}

function renderDaylightArc(sunriseIso, sunsetIso, currentIso) {
  if (!sunriseIso || !sunsetIso) return;
  const sr = new Date(sunriseIso);
  const ss = new Date(sunsetIso);
  const now = new Date(currentIso || Date.now());
  const fmtHM = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  $('sunriseTime').textContent = fmtHM(sr);
  $('sunsetTime').textContent = fmtHM(ss);

  const totalMin = Math.max(0, Math.round((ss - sr) / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  $('daylightDuration').textContent = `낮 길이 ${h}시간 ${m}분`;

  const t = Math.min(Math.max((now - sr) / Math.max(1, ss - sr), 0), 1);
  const arcLen = Math.PI * 100; // semicircle r=100
  const progressPath = $('sunArcProgress');
  progressPath.setAttribute('stroke-dasharray', `${arcLen}`);
  progressPath.setAttribute('stroke-dashoffset', `${arcLen * (1 - t)}`);

  const angle = Math.PI * (1 - t); // PI (left) -> 0 (right)
  const cx = 120 + 100 * Math.cos(angle);
  const cy = 122 - 100 * Math.sin(angle);
  const dot = $('sunDot');
  dot.setAttribute('cx', cx.toFixed(1));
  dot.setAttribute('cy', cy.toFixed(1));
  dot.style.opacity = now >= sr && now <= ss ? '1' : '0.45';
}

function renderHourlyChart() {
  const fc = state.forecast;
  if (!fc || typeof Chart === 'undefined') return;

  const h = fc.hourly;
  const start = findCurrentHourIndex(h.time, fc.current.time);
  const end = Math.min(start + state.hourRange, h.time.length);

  const labels = [];
  const tempArr = [];
  const appArr = [];
  const popArr = [];
  const precipArr = [];
  const snowArr = [];
  const windArr = [];
  const gustArr = [];
  const humArr = [];
  const dewArr = [];
  const pressArr = [];
  const uvArr = [];

  for (let i = start; i < end; i++) {
    const tStr = h.time[i];
    const hour = tStr.slice(11, 16);
    const dayTag = i === start ? '지금' : (hour === '00:00' ? `${Number(tStr.slice(5, 7))}/${Number(tStr.slice(8, 10))}` : hour);
    labels.push(dayTag);
    tempArr.push(rawTemp(h.temperature_2m[i]));
    appArr.push(rawTemp(h.apparent_temperature[i]));
    popArr.push(h.precipitation_probability[i] ?? 0);
    precipArr.push(h.precipitation?.[i] != null ? +h.precipitation[i].toFixed(1) : 0);
    snowArr.push(h.snowfall_slr?.[i] != null ? +h.snowfall_slr[i].toFixed(1) : (h.snowfall?.[i] != null ? +h.snowfall[i].toFixed(1) : 0));
    windArr.push(rawWind(h.wind_speed_10m[i]));
    gustArr.push(rawWind(h.wind_gusts_10m[i]));
    humArr.push(h.relative_humidity_2m[i] ?? 0);
    dewArr.push(rawTemp(h.dew_point_2m[i]));
    pressArr.push(h.pressure_msl[i] != null ? +h.pressure_msl[i].toFixed(1) : null);
    uvArr.push(h.uv_index[i] != null ? +h.uv_index[i].toFixed(1) : 0);
  }

  let datasets = [];
  let yRightTitle = '';
  let yLeftTitle = '';
  let hasPrecipAxis = false;

  if (state.chartMode === 'temp') {
    yLeftTitle = `°${state.prefs.tempUnit}`;
    yRightTitle = '강수확률 %';
    hasPrecipAxis = true;
    datasets = [
      {
        type: 'bar',
        label: '강수확률 (%)',
        data: popArr,
        yAxisID: 'y1',
        backgroundColor: 'rgba(56, 189, 248, 0.28)',
        borderColor: 'rgba(56, 189, 248, 0.55)',
        borderWidth: 1,
        borderRadius: 4,
      },
      {
        type: 'bar',
        label: '예상 강수량 (mm)',
        data: precipArr,
        yAxisID: 'y2',
        backgroundColor: 'rgba(129, 140, 248, 0.62)',
        borderColor: 'rgba(165, 180, 252, 0.9)',
        borderWidth: 1,
        borderRadius: 4,
      },
      {
        type: 'bar',
        label: '예상 적설량 (cm)',
        data: snowArr,
        yAxisID: 'y2',
        backgroundColor: 'rgba(226, 232, 240, 0.72)',
        borderColor: 'rgba(248, 250, 252, 0.95)',
        borderWidth: 1,
        borderRadius: 4,
      },
      {
        type: 'line',
        label: `기온 (°${state.prefs.tempUnit})`,
        data: tempArr,
        yAxisID: 'y',
        borderColor: '#fb923c',
        backgroundColor: 'rgba(251, 146, 60, 0.14)',
        fill: true,
        tension: 0.35,
        pointRadius: 2.5,
      },
      {
        type: 'line',
        label: `체감 (°${state.prefs.tempUnit})`,
        data: appArr,
        yAxisID: 'y',
        borderColor: '#facc15',
        borderDash: [5, 5],
        tension: 0.35,
        pointRadius: 0,
      },
    ];
  } else if (state.chartMode === 'wind') {
    yLeftTitle = windUnitLabel();
    datasets = [
      {
        type: 'line',
        label: `풍속 (${windUnitLabel()})`,
        data: windArr,
        yAxisID: 'y',
        borderColor: '#2dd4bf',
        backgroundColor: 'rgba(45, 212, 191, 0.18)',
        fill: true,
        tension: 0.35,
        pointRadius: 2.5,
      },
      {
        type: 'line',
        label: `돌풍 (${windUnitLabel()})`,
        data: gustArr,
        yAxisID: 'y',
        borderColor: '#38bdf8',
        borderDash: [5, 4],
        tension: 0.35,
        pointRadius: 0,
      },
    ];
  } else if (state.chartMode === 'humidity') {
    yLeftTitle = '습도 %';
    yRightTitle = `이슬점 °${state.prefs.tempUnit}`;
    datasets = [
      {
        type: 'line',
        label: '상대습도 (%)',
        data: humArr,
        yAxisID: 'y',
        borderColor: '#60a5fa',
        backgroundColor: 'rgba(96, 165, 250, 0.18)',
        fill: true,
        tension: 0.35,
        pointRadius: 2,
      },
      {
        type: 'line',
        label: `이슬점 (°${state.prefs.tempUnit})`,
        data: dewArr,
        yAxisID: 'y1',
        borderColor: '#a78bfa',
        tension: 0.35,
        pointRadius: 0,
      },
    ];
  } else {
    yLeftTitle = '기압 hPa';
    yRightTitle = 'UV 지수';
    datasets = [
      {
        type: 'line',
        label: '해면 기압 (hPa)',
        data: pressArr,
        yAxisID: 'y',
        borderColor: '#a78bfa',
        backgroundColor: 'rgba(167, 139, 250, 0.15)',
        fill: true,
        tension: 0.35,
        pointRadius: 2,
      },
      {
        type: 'bar',
        label: '자외선 (UV)',
        data: uvArr,
        yAxisID: 'y1',
        backgroundColor: 'rgba(250, 204, 21, 0.38)',
        borderRadius: 4,
      },
    ];
  }

  const ctx = $('hourlyChart').getContext('2d');
  if (state.charts.hourly) state.charts.hourly.destroy();

  const scales = {
    x: {
      ticks: { color: '#94a3b8', maxTicksLimit: 12, font: { size: 11 } },
      grid: { color: 'rgba(148, 163, 184, 0.08)' },
    },
    y: {
      position: 'left',
      ticks: { color: '#cbd5e1', font: { size: 11 } },
      grid: { color: 'rgba(148, 163, 184, 0.1)' },
      title: { display: Boolean(yLeftTitle), text: yLeftTitle, color: '#94a3b8', font: { size: 11 } },
    },
  };

  if (yRightTitle) {
    scales.y1 = {
      position: 'right',
      ticks: { color: '#7dd3fc', font: { size: 11 } },
      grid: { drawOnChartArea: false },
      title: { display: true, text: yRightTitle, color: '#7dd3fc', font: { size: 11 } },
      ...(state.chartMode === 'temp' ? { min: 0, max: 100 } : {}),
    };
  }

  if (hasPrecipAxis) {
    const maxAmt = Math.max(...precipArr, ...snowArr, 0);
    scales.y2 = {
      position: 'right',
      beginAtZero: true,
      suggestedMax: Math.max(3, Math.ceil(maxAmt * 1.25)),
      ticks: { color: '#a5b4fc', font: { size: 11 } },
      grid: { drawOnChartArea: false },
      title: { display: true, text: '강수 mm / 적설 cm', color: '#a5b4fc', font: { size: 11 } },
    };
  }

  state.charts.hourly = new Chart(ctx, {
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: '#e2e8f0', usePointStyle: true, boxWidth: 10, font: { size: 12 } },
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          borderColor: 'rgba(148, 163, 184, 0.3)',
          borderWidth: 1,
          titleColor: '#f8fafc',
          bodyColor: '#e2e8f0',
          padding: 10,
          callbacks: {
            label(ctx) {
              const lbl = ctx.dataset.label || '';
              const v = ctx.parsed.y;
              if (v == null) return `${lbl}: --`;
              if (lbl.includes('강수량')) return `${lbl}: ${v.toFixed(1)} mm`;
              if (lbl.includes('적설량')) return `${lbl}: ${v.toFixed(1)} cm${state.forecast?._mode === 'kma' ? ' (기상청)' : ' (SLR 보정)'}`;
              if (lbl.includes('강수확률')) return `${lbl}: ${Math.round(v)}%`;
              return `${lbl}: ${v}`;
            },
          },
        },
      },
      scales,
    },
  });

  // Hourly Strip
  const stripHtml = [];
  for (let i = start; i < end; i++) {
    const tStr = h.time[i];
    const wmo = getWMO(h.weather_code[i], h.is_day[i]);
    const pop = h.precipitation_probability[i] ?? 0;
    const mm = h.precipitation?.[i] ?? 0;
    const snowRaw = h.snowfall?.[i] ?? 0;
    const snow = h.snowfall_slr?.[i] ?? snowRaw;
    stripHtml.push(`
      <div class="hour-pill ${i === start ? 'now' : ''}" title="${wmo.text} · 강수확률 ${pop}% · 예상 강수량 ${mm.toFixed(1)}mm${snow > 0 ? ` · 예상 적설량 ${snow.toFixed(1)}cm (모델 기본 ${snowRaw.toFixed(1)}cm)` : ''}">
        <span class="h-time">${i === start ? '지금' : tStr.slice(11, 16)}</span>
        <span class="h-ico">${wmo.icon}</span>
        <span class="h-temp">${fmtTemp(h.temperature_2m[i])}</span>
        <span class="h-pop">${pop > 0 ? `💧${pop}%` : '&nbsp;'}</span>
        <span class="h-mm">${mm > 0 ? `${mm.toFixed(1)}mm` : '&nbsp;'}</span>
        <span class="h-snow">${snow > 0 ? `❄️${snow.toFixed(1)}cm` : '&nbsp;'}</span>
      </div>
    `);
  }
  $('hourlyStrip').innerHTML = stripHtml.join('');
}

function renderDaily() {
  const fc = state.forecast;
  if (!fc) return;

  const d = fc.daily;
  const count = Math.min(state.dayRange, d.time.length);
  const allMins = d.temperature_2m_min.slice(0, count);
  const allMaxs = d.temperature_2m_max.slice(0, count);
  const globalMin = Math.min(...allMins);
  const globalMax = Math.max(...allMaxs);
  const span = Math.max(1, globalMax - globalMin);

  const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
  const rows = [];
  for (let i = 0; i < count; i++) {
    const dateObj = new Date(`${d.time[i]}T12:00:00`);
    const label = i === 0 ? '오늘' : i === 1 ? '내일' : `${dayNames[dateObj.getDay()]}요일`;
    const dateShort = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
    const wmo = getWMO(d.weather_code[i], 1);
    const pop = d.precipitation_probability_max[i] ?? 0;
    const min = d.temperature_2m_min[i];
    const max = d.temperature_2m_max[i];
    const leftPct = ((min - globalMin) / span) * 100;
    const widthPct = Math.max(8, ((max - min) / span) * 100);

    const snowSum = d.snowfall_sum?.[i] ?? 0;
    rows.push(`
      <div class="daily-row" title="${wmo.text} · 강수량 ${(d.precipitation_sum[i] ?? 0).toFixed(1)}mm${snowSum > 0 ? ` · 적설량 ${snowSum.toFixed(1)}cm` : ''} · 최대풍속 ${fmtWind(d.wind_speed_10m_max[i])}">
        <div class="daily-day">${label}<span class="daily-date">${dateShort}</span></div>
        <div class="daily-ico">${wmo.icon}</div>
        <div class="daily-pop">${pop > 0 ? `${pop}%` : ''}</div>
        <div class="daily-min">${fmtTemp(min)}</div>
        <div class="range-bar-track">
          <div class="range-bar-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></div>
        </div>
        <div class="daily-max">${fmtTemp(max)}</div>
      </div>
    `);
  }
  $('dailyList').innerHTML = rows.join('');

  // Daily 14-day Trend Chart
  if (typeof Chart === 'undefined') return;
  const ctx = $('dailyChart').getContext('2d');
  if (state.charts.daily) state.charts.daily.destroy();

  const labels = d.time.map((t, i) => {
    const dt = new Date(`${t}T12:00:00`);
    return i === 0 ? '오늘' : `${dt.getMonth() + 1}/${dt.getDate()}(${dayNames[dt.getDay()]})`;
  });

  state.charts.daily = new Chart(ctx, {
    data: {
      labels,
      datasets: [
        {
          type: 'bar',
          label: '누적 강수량 (mm)',
          data: d.precipitation_sum.map((v) => +(v ?? 0).toFixed(1)),
          yAxisID: 'y1',
          backgroundColor: 'rgba(56, 189, 248, 0.28)',
          borderRadius: 4,
        },
        {
          type: 'bar',
          label: '누적 적설량 (cm)',
          data: (d.snowfall_sum || []).map((v) => +(v ?? 0).toFixed(1)),
          yAxisID: 'y1',
          backgroundColor: 'rgba(226, 232, 240, 0.72)',
          borderColor: 'rgba(248, 250, 252, 0.9)',
          borderWidth: 1,
          borderRadius: 4,
        },
        {
          type: 'line',
          label: `최고 (°${state.prefs.tempUnit})`,
          data: d.temperature_2m_max.map(rawTemp),
          yAxisID: 'y',
          borderColor: '#fb923c',
          tension: 0.35,
          pointRadius: 3,
        },
        {
          type: 'line',
          label: `최저 (°${state.prefs.tempUnit})`,
          data: d.temperature_2m_min.map(rawTemp),
          yAxisID: 'y',
          borderColor: '#38bdf8',
          tension: 0.35,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: '#e2e8f0', usePointStyle: true, boxWidth: 10 } },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          borderColor: 'rgba(148, 163, 184, 0.3)',
          borderWidth: 1,
          callbacks: {
            label(ctx) {
              const lbl = ctx.dataset.label || '';
              const v = ctx.parsed.y;
              if (v == null) return `${lbl}: --`;
              if (lbl.includes('강수량')) return `${lbl}: ${v.toFixed(1)} mm`;
              if (lbl.includes('적설량')) return `${lbl}: ${v.toFixed(1)} cm`;
              return `${lbl}: ${v}`;
            },
          },
        },
      },
      scales: {
        x: { ticks: { color: '#94a3b8', font: { size: 11 } }, grid: { color: 'rgba(148, 163, 184, 0.08)' } },
        y: {
          position: 'left',
          ticks: { color: '#cbd5e1', font: { size: 11 } },
          grid: { color: 'rgba(148, 163, 184, 0.1)' },
          title: { display: true, text: `°${state.prefs.tempUnit}`, color: '#94a3b8' },
        },
        y1: {
          position: 'right',
          beginAtZero: true,
          ticks: { color: '#7dd3fc', font: { size: 11 } },
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'mm / cm', color: '#7dd3fc' },
        },
      },
    },
  });
}

function renderAirQuality() {
  const aq = state.airQuality;
  if (!aq || !aq.current) return;
  const c = aq.current;
  const info = aqiInfo(c.us_aqi);

  $('aqiValue').textContent = c.us_aqi != null ? Math.round(c.us_aqi) : '--';
  $('euAqiValue').textContent = c.european_aqi != null ? Math.round(c.european_aqi) : '--';
  $('aqiTitle').textContent = info.label;
  $('aqiDesc').textContent = info.desc;

  const badge = $('aqiBadge');
  badge.textContent = info.label;
  badge.style.background = `${info.color}28`;
  badge.style.color = info.color;
  badge.style.border = `1px solid ${info.color}66`;

  const ring = $('aqiRingFill');
  const circ = 2 * Math.PI * 50;
  const pct = Math.min(Math.max((c.us_aqi ?? 0) / 300, 0), 1);
  ring.style.stroke = info.color;
  ring.style.strokeDashoffset = `${circ * (1 - pct)}`;

  const fmtUg = (v) => v != null ? `${v.toFixed(1)} μg/m³` : '--';
  $('valPM25').textContent = fmtUg(c.pm2_5);
  $('valPM10').textContent = fmtUg(c.pm10);
  $('valO3').textContent = fmtUg(c.ozone);
  $('valNO2').textContent = fmtUg(c.nitrogen_dioxide);
  $('valSO2').textContent = fmtUg(c.sulphur_dioxide);
  $('valCO').textContent = c.carbon_monoxide != null ? `${Math.round(c.carbon_monoxide)} μg/m³` : '--';

  // Mini 24h PM chart
  if (typeof Chart === 'undefined' || !aq.hourly?.time) return;
  const idx = findCurrentHourIndex(aq.hourly.time, c.time);
  const end = Math.min(idx + 24, aq.hourly.time.length);
  const labels = [];
  const pm25 = [];
  const pm10 = [];
  for (let i = idx; i < end; i++) {
    labels.push(i === idx ? '지금' : aq.hourly.time[i].slice(11, 16));
    pm25.push(aq.hourly.pm2_5[i]);
    pm10.push(aq.hourly.pm10[i]);
  }
  const ctx = $('aqiChart').getContext('2d');
  if (state.charts.aqi) state.charts.aqi.destroy();
  state.charts.aqi = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'PM2.5', data: pm25, borderColor: '#fb923c', backgroundColor: 'rgba(251,146,60,0.14)', fill: true, tension: 0.35, pointRadius: 0 },
        { label: 'PM10', data: pm10, borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.12)', fill: true, tension: 0.35, pointRadius: 0 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#cbd5e1', boxWidth: 10, font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: '#94a3b8', maxTicksLimit: 8, font: { size: 10 } }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.1)' } },
      },
    },
  });
}

/* ========================= Watchlist & Compare ========================= */

function isPinned(city) {
  return state.watchlist.some((c) => cityKey(c) === cityKey(city));
}

function updatePinButton() {
  const btn = $('pinCityBtn');
  if (isPinned(state.activeCity)) {
    btn.textContent = '★ 관심 지역 해제';
  } else {
    btn.textContent = '☆ 관심 지역 저장';
  }
}

function renderWatchlistChips() {
  const wrap = $('watchlistChips');
  const activeKey = cityKey(state.activeCity);
  wrap.innerHTML = state.watchlist.map((city, idx) => {
    const key = cityKey(city);
    const sum = state.watchlistSummary.get(key);
    const temp = sum?.fc?.current?.temperature_2m;
    const icon = sum?.fc?.current ? getWMO(sum.fc.current.weather_code, sum.fc.current.is_day).icon : '📍';
    return `
      <button type="button" class="chip ${key === activeKey ? 'active' : ''}" data-city-idx="${idx}">
        <span>${icon}</span>
        <span>${city.name}</span>
        <span class="chip-temp">${temp != null ? fmtTemp(temp) : ''}</span>
      </button>
    `;
  }).join('');

  wrap.querySelectorAll('[data-city-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const city = state.watchlist[Number(btn.dataset.cityIdx)];
      if (city) selectCity(city);
    });
  });
}

function renderCompareTable() {
  const tbody = $('compareTableBody');
  tbody.innerHTML = state.watchlist.map((city, idx) => {
    const sum = state.watchlistSummary.get(cityKey(city));
    const cur = sum?.fc?.current;
    const d = sum?.fc?.daily;
    const aq = sum?.aq?.current;
    const wmo = cur ? getWMO(cur.weather_code, cur.is_day) : { icon: '⏳', text: '불러오는 중' };
    const aqiLbl = aq?.us_aqi != null ? `${Math.round(aq.us_aqi)} (${aq.pm2_5 != null ? aq.pm2_5.toFixed(0) : '--'} μg/m³)` : '--';
    return `
      <tr>
        <td><strong>${city.name}</strong> <span class="muted small">${city.country || ''}</span></td>
        <td>${wmo.icon} ${wmo.text}</td>
        <td><strong>${cur ? fmtTemp(cur.temperature_2m) : '--'}</strong></td>
        <td>${cur ? fmtTemp(cur.apparent_temperature) : '--'}</td>
        <td>${d ? `${fmtTemp(d.temperature_2m_min[0])} / ${fmtTemp(d.temperature_2m_max[0])}` : '--'}</td>
        <td>${cur ? `${Math.round(cur.relative_humidity_2m)}%` : '--'}</td>
        <td>${cur ? fmtWind(cur.wind_speed_10m) : '--'}</td>
        <td>${d ? `${d.precipitation_probability_max[0] ?? 0}%` : '--'}</td>
        <td>${aqiLbl}</td>
        <td>
          <button type="button" class="btn-link" data-jump-idx="${idx}">보기</button>
          ${state.watchlist.length > 1 ? `<button type="button" class="btn-del" data-del-idx="${idx}">삭제</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-jump-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const city = state.watchlist[Number(btn.dataset.jumpIdx)];
      if (city) {
        selectCity(city);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });
  tbody.querySelectorAll('[data-del-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delIdx);
      const removed = state.watchlist.splice(idx, 1)[0];
      if (removed && cityKey(removed) === cityKey(state.activeCity)) {
        state.activeCity = state.watchlist[0];
        selectCity(state.activeCity);
      }
      saveStorage();
      renderWatchlistChips();
      renderCompareTable();
      updatePinButton();
    });
  });
}

/* ========================= Radar Map (Leaflet + RainViewer) ========================= */

function setBasemap(mode) {
  if (!state.map) return;
  state.basemap = mode;
  state.baseLayers.forEach((l) => {
    if (state.map.hasLayer(l)) state.map.removeLayer(l);
  });
  state.baseLayers = [];

  if (mode === 'osm') {
    // tile.openstreetmap.org는 file://(빈 Referer) 요청을 차단하므로, Referer 없이도 동작하며 한글 지명이 깔끔한 HOT 미러 사용
    const osmHot = L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors, Tiles by Humanitarian OSM Team',
      subdomains: 'abc',
      maxZoom: 12,
      zIndex: 100,
    }).addTo(state.map);
    state.baseLayers.push(osmHot);
  } else {
    const darkBase = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: '&copy; Esri, HERE, Garmin',
        maxZoom: 12,
        zIndex: 100,
      }
    ).addTo(state.map);
    const darkLabels = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 12,
        zIndex: 350,
        opacity: 0.9,
      }
    ).addTo(state.map);
    state.baseLayers.push(darkBase, darkLabels);
  }
}

function initMap() {
  if (typeof L === 'undefined') {
    $('radarTimestamp').textContent = '지도 라이브러리(Leaflet)를 불러오지 못했습니다.';
    return;
  }
  const { latitude, longitude } = state.activeCity;
  state.map = L.map('weatherMap', {
    zoomControl: true,
    attributionControl: true,
    minZoom: 3,
    maxZoom: 12,
  }).setView([latitude, longitude], 6);

  setBasemap(state.basemap);

  state.marker = L.marker([latitude, longitude]).addTo(state.map).bindPopup(state.activeCity.name);
  loadRadarFrames();
}

function updateMapCenter() {
  if (!state.map) return;
  const { latitude, longitude, name } = state.activeCity;
  state.map.setView([latitude, longitude], Math.min(state.map.getZoom() || 6, 7), { animate: true });
  if (state.marker) {
    state.marker.setLatLng([latitude, longitude]).bindPopup(name);
  }
}

async function loadRadarFrames() {
  try {
    const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
    if (!res.ok) throw new Error('RainViewer fetch failed');
    state.radarData = await res.json();
    applyRadarLayerType();
  } catch {
    $('radarTimestamp').textContent = 'RainViewer 레이더 데이터를 불러올 수 없습니다.';
  }
}

function applyRadarLayerType() {
  stopRadarPlay();
  state.radarLayers.forEach((layer) => {
    if (state.map && state.map.hasLayer(layer)) state.map.removeLayer(layer);
  });
  state.radarLayers = [];
  if (!state.radarData || !state.map) return;

  // RainViewer 무료 티어는 최근 2시간 관측(past) 레이더와 최대 zoom 7을 제공합니다.
  const frames = state.radarData.radar?.past || [];
  state.radarFrames = frames;
  if (!frames.length) {
    $('radarTimestamp').textContent = '표시할 레이더 프레임이 없습니다.';
    return;
  }

  const host = state.radarData.host || 'https://tilecache.rainviewer.com';
  // Universal Blue (2) — 무료 티어 지원 색상표, maxNativeZoom: 7로 확대 시 타일 오류 방지
  state.radarLayers = frames.map((f) =>
    L.tileLayer(`${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, {
      tileSize: 256,
      maxNativeZoom: 7,
      maxZoom: 12,
      opacity: 0,
      zIndex: 300,
    }).addTo(state.map)
  );

  const slider = $('radarSlider');
  slider.max = String(frames.length - 1);
  state.radarIndex = frames.length - 1;
  showRadarFrame(state.radarIndex);
}

function showRadarFrame(idx) {
  if (!state.radarLayers.length) return;
  state.radarLayers.forEach((layer, i) => {
    layer.setOpacity(i === idx ? 0.72 : 0);
  });
  state.radarIndex = idx;
  $('radarSlider').value = String(idx);
  const f = state.radarFrames[idx];
  const d = new Date(f.time * 1000);
  const label = d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('radarFrameInfo').textContent = `${label} (관측)`;
  $('radarTimestamp').textContent = `RainViewer 강수 레이더 · ${label} 관측 (최근 2시간, 무료 티어 최대 줌 7 자동 확대)`;
}

function stopRadarPlay() {
  state.radarPlaying = false;
  if (state.radarTimer) {
    clearInterval(state.radarTimer);
    state.radarTimer = null;
  }
  $('radarPlayIcon').textContent = '▶';
  $('radarPlayLabel').textContent = '재생';
}

function toggleRadarPlay() {
  if (!state.radarFrames.length) return;
  if (state.radarPlaying) {
    stopRadarPlay();
    return;
  }
  state.radarPlaying = true;
  $('radarPlayIcon').textContent = '⏸';
  $('radarPlayLabel').textContent = '정지';
  state.radarTimer = setInterval(() => {
    const next = (state.radarIndex + 1) % state.radarFrames.length;
    showRadarFrame(next);
  }, 650);
}

/* ========================= City Selection & Refresh ========================= */

async function selectCity(city) {
  state.activeCity = city;
  saveStorage();
  renderWatchlistChips();
  updateMapCenter();
  await refreshActiveCity();
}

async function refreshActiveCity() {
  showBanner('');
  const { latitude, longitude } = state.activeCity;
  try {
    const [fcRes, aqRes, kmaRes] = await Promise.allSettled([
      fetchForecast(latitude, longitude),
      fetchAirQuality(latitude, longitude),
      fetchKma(latitude, longitude),
    ]);
    if (fcRes.status !== 'fulfilled') {
      throw fcRes.reason || new Error('날씨 API 응답 오류');
    }
    state.rawForecast = fcRes.value;
    state.kmaData = kmaRes.status === 'fulfilled' ? kmaRes.value : { status: 'unavailable' };
    state.airQuality = aqRes.status === 'fulfilled' ? aqRes.value : null;
    applyActiveModel();
    if (state.airQuality) renderAirQuality();
  } catch (err) {
    showBanner(`데이터를 불러오는 중 오류가 발생했습니다: ${err.message}`);
  }
}

/* ========================= Event Binding ========================= */

function bindEvents() {
  // Search autocomplete
  let searchTimer = null;
  const searchInput = $('citySearch');
  const resultsEl = $('searchResults');

  let lastSearchItems = [];

  const renderSearchResults = (items) => {
    lastSearchItems = items;
    if (!items.length) {
      resultsEl.innerHTML = '<li class="muted">검색 결과가 없습니다. (예: 쌍문4동, 강남구 역삼동, 서울)</li>';
    } else {
      resultsEl.innerHTML = items.map((item, i) => `
        <li data-idx="${i}">
          <strong>${item.name}</strong>
          <span class="search-item-sub">${[item.admin1, item.country].filter(Boolean).join(', ')}</span>
        </li>
      `).join('');
      resultsEl.querySelectorAll('li[data-idx]').forEach((li) => {
        li.addEventListener('click', () => {
          const picked = items[Number(li.dataset.idx)];
          resultsEl.classList.add('hidden');
          searchInput.value = '';
          selectCity({
            name: picked.name,
            admin1: picked.admin1 || '',
            country: picked.country || '',
            latitude: picked.latitude,
            longitude: picked.longitude,
          });
        });
      });
    }
    resultsEl.classList.remove('hidden');
  };

  const runSearch = async (q) => {
    try {
      resultsEl.innerHTML = '<li class="muted">검색 중...</li>';
      resultsEl.classList.remove('hidden');
      const items = await searchCities(q);
      if (searchInput.value.trim() !== q) return;
      renderSearchResults(items);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      resultsEl.classList.add('hidden');
    }
  };

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    clearTimeout(searchTimer);
    if (q.length < 2) {
      lastSearchItems = [];
      resultsEl.classList.add('hidden');
      return;
    }
    const delay = /[가-힣]/.test(q) ? 380 : 250;
    searchTimer = setTimeout(() => runSearch(q), delay);
  });

  searchInput.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = searchInput.value.trim();
    if (q.length < 2) return;
    clearTimeout(searchTimer);
    if (!resultsEl.classList.contains('hidden') && lastSearchItems.length) {
      const picked = lastSearchItems[0];
      resultsEl.classList.add('hidden');
      searchInput.value = '';
      selectCity({
        name: picked.name,
        admin1: picked.admin1 || '',
        country: picked.country || '',
        latitude: picked.latitude,
        longitude: picked.longitude,
      });
      return;
    }
    await runSearch(q);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) resultsEl.classList.add('hidden');
  });

  // Geolocation
  $('geoBtn').addEventListener('click', () => {
    if (!navigator.geolocation) {
      showBanner('이 브라우저에서는 위치 정보(Geolocation)를 지원하지 않습니다.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let name = '현재 위치';
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=ko`);
          const data = await r.json();
          name = data.address?.city || data.address?.town || data.address?.county || '현재 위치';
        } catch {}
        selectCity({ name, admin1: '', country: '', latitude, longitude });
      },
      () => showBanner('위치 권한이 거부되었거나 현재 위치를 가져올 수 없습니다.')
    );
  });

  // Refresh
  $('refreshBtn').addEventListener('click', () => {
    refreshActiveCity();
    fetchWatchlistSummaries();
    loadRadarFrames();
  });

  // Temp unit toggle
  document.querySelectorAll('[data-temp-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.tempUnit = btn.dataset.tempUnit;
      document.querySelectorAll('[data-temp-unit]').forEach((b) => b.classList.toggle('active', b === btn));
      saveStorage();
      renderHeroAndMetrics();
      renderEnsemblePanel();
      renderHourlyChart();
      renderDaily();
      renderWatchlistChips();
      if (!$('compareSection').classList.contains('hidden')) renderCompareTable();
    });
  });

  // Wind unit toggle
  document.querySelectorAll('[data-wind-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.windUnit = btn.dataset.windUnit;
      document.querySelectorAll('[data-wind-unit]').forEach((b) => b.classList.toggle('active', b === btn));
      saveStorage();
      renderHeroAndMetrics();
      renderEnsemblePanel();
      renderHourlyChart();
      if (!$('compareSection').classList.contains('hidden')) renderCompareTable();
    });
  });

  // Hour range
  document.querySelectorAll('[data-hour-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hourRange = Number(btn.dataset.hourRange);
      document.querySelectorAll('[data-hour-range]').forEach((b) => b.classList.toggle('active', b === btn));
      renderHourlyChart();
    });
  });

  // Chart mode
  document.querySelectorAll('[data-chart-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chartMode = btn.dataset.chartMode;
      document.querySelectorAll('[data-chart-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      renderHourlyChart();
    });
  });

  // Day range
  document.querySelectorAll('[data-day-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dayRange = Number(btn.dataset.dayRange);
      document.querySelectorAll('[data-day-range]').forEach((b) => b.classList.toggle('active', b === btn));
      renderDaily();
    });
  });

  // Pin / unpin city
  $('pinCityBtn').addEventListener('click', () => {
    const key = cityKey(state.activeCity);
    const idx = state.watchlist.findIndex((c) => cityKey(c) === key);
    if (idx >= 0) {
      if (state.watchlist.length === 1) {
        showBanner('최소 1개의 관심 지역은 유지되어야 합니다.');
        return;
      }
      state.watchlist.splice(idx, 1);
    } else {
      state.watchlist.push({ ...state.activeCity });
    }
    saveStorage();
    updatePinButton();
    renderWatchlistChips();
    fetchWatchlistSummaries();
  });

  // Compare panel toggle
  $('compareToggleBtn').addEventListener('click', () => {
    const sec = $('compareSection');
    const opening = sec.classList.contains('hidden');
    sec.classList.toggle('hidden');
    $('compareToggleBtn').textContent = opening ? '📊 지역 비교 닫기' : '📊 지역 비교 열기';
    if (opening) {
      renderCompareTable();
      sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
  $('closeCompareBtn').addEventListener('click', () => {
    $('compareSection').classList.add('hidden');
    $('compareToggleBtn').textContent = '📊 지역 비교 열기';
  });

  // Model selector buttons
  document.querySelectorAll('[data-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      state.activeModel = btn.dataset.model;
      applyActiveModel();
    });
  });

  // Basemap controls
  document.querySelectorAll('[data-basemap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-basemap]').forEach((b) => b.classList.toggle('active', b === btn));
      setBasemap(btn.dataset.basemap);
    });
  });
  $('radarPlayBtn').addEventListener('click', toggleRadarPlay);
  $('radarSlider').addEventListener('input', (e) => {
    stopRadarPlay();
    showRadarFrame(Number(e.target.value));
  });
}

/* ========================= Bootstrap ========================= */

function syncUnitButtonsFromPrefs() {
  document.querySelectorAll('[data-temp-unit]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tempUnit === state.prefs.tempUnit);
  });
  document.querySelectorAll('[data-wind-unit]').forEach((b) => {
    b.classList.toggle('active', b.dataset.windUnit === state.prefs.windUnit);
  });
}

async function init() {
  loadStorage();
  syncUnitButtonsFromPrefs();
  bindEvents();
  renderWatchlistChips();
  initMap();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  await refreshActiveCity();
  fetchWatchlistSummaries();
}

document.addEventListener('DOMContentLoaded', init);
