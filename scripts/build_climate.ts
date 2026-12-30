/**
 * Builds public/data/v1/climate.json: 1991-2020 monthly climate normals for every country
 * (population-weighted over Natural Earth places) and for the admin-1 regions of AU, BR, CA, CN,
 * ID, IN, RU, US and ZA, plus a 0-100 comfort score per month. See docs/research/climate-data.md.
 *
 *   node scripts/build_climate.ts      (Node >= 22.18 strips the types; or `npx tsx scripts/build_climate.ts`)
 *
 * Sources (all redistributable):
 *   CRU TS 4.09, 0.5° land grid (UK Open Government Licence, Climatic Research Unit, UEA, and Met Office)
 *   NOAA ERSST v5, 2° sea-surface temperature (public domain)
 *   NOAA IBTrACS v04r01 tropical cyclone tracks (public domain)
 *   Natural Earth populated places and 50m admin-1 boundaries (public domain)
 *   Meteostat station normals (CC BY 4.0), only to fit the cloud-to-sunshine relation
 * Downloads ~420 MB once into the OS temp dir; re-runs use the cache.
 */
import assert from 'node:assert/strict';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, gzipSync } from 'node:zlib';

const Y0 = 1991, Y1 = 2020, YEARS = Y1 - Y0 + 1;
const CACHE = join(tmpdir(), 'wanderer-climate-cache');
const OUT = new URL('../public/data/v1/climate.json', import.meta.url);
const CRU = 'https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/cruts.2503051245.v4.09';
const CRU_SCALE = { tmx: 10, tmn: 10, pre: 10, vap: 10, wet: 100, cld: 10 }; // ASCII grids store value x scale
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
const REGION_COUNTRIES = ['AUS', 'BRA', 'CAN', 'CHN', 'IDN', 'IND', 'RUS', 'USA', 'ZAF'];
const CODE_FIX: Record<string, string> = { KOS: 'XK', SOL: 'SO', CYN: 'CY' }; // Natural Earth has -99 for these
const SST_RADIUS_KM = 250, STORM_RADIUS_KM = 300;

// Every knob of the comfort score. Score = 100 minus penalties, clamped to 0..100.
const SCORE = {
  coldBelow: 20, coldPerDeg: 3.5, // average daytime high (°C)
  hotAbove: 30, hotPerDeg: 8,
  tempMax: 70,
  rainFrom: 60, rainPerMm: 0.19, rainMax: 45, // mm per month
  dewFrom: 18, dewPerDeg: 4, dewMax: 25, // dew point (°C): muggy above 18
  sunBelow: 6, sunPerHour: 5, sunMax: 25, // sunshine hours per day
  stormPerProb: 60, stormMax: 30, // share of years with a >=34 kt storm within STORM_RADIUS_KM
  best: 70, okay: 45,
};

type Normal = { tmax: number; tmin: number; precip: number; wetDays: number; dew: number; rh: number; sun: number; sst: number | null; storm: number };
type Place = { lat: number; lon: number; w: number };

const ramp = (x: number, from: number, per: number, max: number) => Math.min(max, Math.max(0, x - from) * per);

function comfort(n: Normal) {
  const pen = [
    ramp(-n.tmax, -SCORE.coldBelow, SCORE.coldPerDeg, SCORE.tempMax),
    ramp(n.tmax, SCORE.hotAbove, SCORE.hotPerDeg, SCORE.tempMax),
    ramp(n.precip, SCORE.rainFrom, SCORE.rainPerMm, SCORE.rainMax),
    ramp(n.dew, SCORE.dewFrom, SCORE.dewPerDeg, SCORE.dewMax),
    ramp(-n.sun, -SCORE.sunBelow, SCORE.sunPerHour, SCORE.sunMax),
    Math.min(SCORE.stormMax, n.storm * SCORE.stormPerProb),
  ];
  return Math.round(Math.max(0, 100 - pen.reduce((a, b) => a + b, 0)));
}
const label = (score: number) => (score >= SCORE.best ? 'best' : score >= SCORE.okay ? 'okay' : 'avoid');

function km(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180, a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

// FAO-56 day length (hours) for the middle of a month.
function dayLength(lat: number, month: number) {
  const doy = 15 + 30.4 * month, decl = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
  const x = -Math.tan((lat * Math.PI) / 180) * Math.tan(decl);
  return (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, x)));
}

// Magnus formula (hPa, °C).
const satVap = (t: number) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));
const dewPoint = (vap: number) => { const g = Math.log(vap / 6.112); return (243.12 * g) / (17.62 - g); };

// ---- downloads ----
async function download(url: string, name: string) {
  const file = join(CACHE, name);
  if (existsSync(file)) return file;
  mkdirSync(CACHE, { recursive: true });
  console.error(`downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as any), createWriteStream(`${file}.part`));
  renameSync(`${file}.part`, file);
  return file;
}

async function* lines(file: string) {
  const input = file.endsWith('.gz') ? createReadStream(file).pipe(createGunzip()) : createReadStream(file);
  yield* createInterface({ input, crlfDelay: Infinity });
}

// Fixed-width integer row parser, used for both CRU (8 chars) and ERSST (6 chars).
function parseRow(line: string, width: number, out: Int32Array) {
  for (let i = 0, p = 0; i < out.length; i++, p += width) {
    let v = 0, neg = false;
    for (let j = p; j < p + width; j++) {
      const c = line.charCodeAt(j);
      if (c === 45) neg = true; else if (c >= 48 && c <= 57) v = v * 10 + c - 48;
    }
    out[i] = neg ? -v : v;
  }
}

// Monthly 1991-2020 mean grid [month][row][col]; NaN where fewer than 20 years have data.
type Grid = { mean: Float32Array; rows: number; cols: number };
function finish(sum: Float64Array, n: Uint8Array, rows: number, cols: number): Grid {
  const mean = new Float32Array(sum.length);
  for (let i = 0; i < sum.length; i++) mean[i] = n[i] >= 20 ? sum[i] / n[i] : NaN;
  return { mean, rows, cols };
}

// CRU TS ASCII: per decade file, 120 months x 360 rows (south first) x 720 cols (from -180), -999 missing.
async function cru(v: keyof typeof CRU_SCALE): Promise<Grid> {
  const sum = new Float64Array(12 * 360 * 720), n = new Uint8Array(sum.length), row = new Int32Array(720);
  for (const d0 of [1991, 2001, 2011]) {
    const name = `cru_ts4.09.${d0}.${d0 + 9}.${v}.dat.gz`;
    let k = 0;
    for await (const line of lines(await download(`${CRU}/${v}/${name}`, name))) {
      assert.equal(line.length, 5760, `${name} line ${k}`);
      parseRow(line, 8, row);
      const base = ((Math.floor(k / 360) % 12) * 360 + (k % 360)) * 720;
      for (let c = 0; c < 720; c++) if (row[c] !== -999) { sum[base + c] += row[c] / CRU_SCALE[v]; n[base + c]++; }
      k++;
    }
    assert.equal(k, 120 * 360, name);
  }
  return finish(sum, n, 360, 720);
}

// ERSST v5 ASCII: per year, 12 months x 180 lines (lon 0..358) x 89 values (lat -88..88), 1/100 °C, -9999 missing.
async function ersst(): Promise<Grid> {
  const sum = new Float64Array(12 * 89 * 180), n = new Uint8Array(sum.length), row = new Int32Array(89);
  for (let y = Y0; y <= Y1; y++) {
    const name = `ersst.v5.${y}.asc`;
    let k = 0;
    for await (const line of lines(await download(`https://www.ncei.noaa.gov/pub/data/cmb/ersst/v5/ascii/${name}`, name))) {
      parseRow(line, 6, row);
      const m = Math.floor(k / 180), lon = k % 180;
      for (let lat = 0; lat < 89; lat++) if (row[lat] > -9000) { const i = (m * 89 + lat) * 180 + lon; sum[i] += row[lat] / 100; n[i]++; }
      k++;
    }
    assert.equal(k, 12 * 180, name);
  }
  return finish(sum, n, 89, 180);
}

// [lat, lon, year, month] of every 6-hourly track fix at tropical-storm strength (>= 34 kt), 1991-2020.
async function storms(): Promise<number[][]> {
  const cache = join(CACHE, `ibtracs_fixes_${Y0}_${Y1}.json`);
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const file = await download('https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.since1980.list.v04r01.csv', 'ibtracs.since1980.csv');
  const rows: number[][] = [];
  let col: Record<string, number> | undefined;
  for await (const line of lines(file)) {
    const f = line.split(',');
    if (!col) { col = Object.fromEntries(f.map((h, i) => [h, i])); continue; }
    const time = f[col.ISO_TIME], year = Number(time.slice(0, 4));
    if (!(year >= Y0 && year <= Y1) || !['00', '06', '12', '18'].includes(time.slice(11, 13))) continue;
    if (Math.max(Number(f[col.WMO_WIND]) || 0, Number(f[col.USA_WIND]) || 0) < 34) continue;
    rows.push([Number(f[col.LAT]), Number(f[col.LON]), year, Number(time.slice(5, 7)) - 1]);
  }
  writeFileSync(cache, JSON.stringify(rows));
  return rows;
}

// Even-odd ray casting over every ring of a GeoJSON Polygon/MultiPolygon.
function inside(lon: number, lat: number, geom: any) {
  let hit = false;
  for (const poly of geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates)
    for (const ring of poly)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
      }
  return hit;
}

// ---- build ----
assert.equal(comfort({ tmax: 39.5, tmin: 25, precip: 16, wetDays: 1, dew: 13, rh: 35, sun: 10, sst: null, storm: 0 }), 30); // Delhi in May

const VARS = ['tmx', 'tmn', 'pre', 'vap', 'wet', 'cld'] as const;
const grid = Object.fromEntries(await Promise.all(VARS.map(async v => [v, await cru(v)] as const))) as Record<(typeof VARS)[number], Grid>;
const sst = await ersst();
const fixes = await storms();
const places = JSON.parse(readFileSync(await download(`${NE}/ne_10m_populated_places_simple.geojson`, 'ne_places.geojson'), 'utf8')).features.map((f: any) => f.properties);
const admin1 = JSON.parse(readFileSync(await download(`${NE}/ne_50m_admin_1_states_provinces.geojson`, 'ne_admin1_50m.geojson'), 'utf8')).features;

// Climate at a point = nearest CRU land cell with data, searching up to 3 cells (~1.5°) out for coasts and islands.
function landCell(lat: number, lon: number) {
  const r0 = Math.floor((lat + 90) / 0.5), c0 = Math.floor((lon + 180) / 0.5);
  for (let d = 0; d <= 3; d++) {
    let best = -1, bestKm = Infinity;
    for (let r = r0 - d; r <= r0 + d; r++) for (let c = c0 - d; c <= c0 + d; c++) {
      if (r < 0 || r >= 360 || Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== d) continue;
      const cc = (c + 720) % 720;
      if (Number.isNaN(grid.tmx.mean[r * 720 + cc])) continue;
      const dist = km(lat, lon, -89.75 + r * 0.5, -179.75 + cc * 0.5);
      if (dist < bestKm) { best = r * 720 + cc; bestKm = dist; }
    }
    if (best >= 0) return best;
  }
  return -1;
}

// CRU has cloud cover but no sunshine. Fit "share of possible sunshine = a + b x cloud fraction" against
// Meteostat station normals (CC BY 4.0; only the two coefficients end up in the output).
const SUN_STATIONS: [string, number, number][] = [
  ['03772', 51.48, -0.45], ['07149', 48.72, 2.38], ['08221', 40.47, -3.56], ['16239', 41.8, 12.58], ['01492', 59.94, 10.72],
  ['27612', 55.83, 37.62], ['04030', 64.13, -21.9], ['62366', 30.13, 31.4], ['63741', -1.32, 36.92], ['68368', -26.13, 28.23],
  ['42182', 28.58, 77.2], ['43003', 19.12, 72.85], ['48455', 13.73, 100.57], ['48698', 1.37, 103.98], ['45005', 22.3, 114.17],
  ['47662', 35.69, 139.75], ['54511', 39.93, 116.28], ['98429', 14.52, 121.0], ['94768', -33.86, 151.2], ['94610', -31.93, 115.98],
  ['94120', -12.42, 130.88], ['74486', 40.65, -73.78], ['72202', 25.8, -80.3], ['72295', 33.93, -118.4], ['72565', 39.83, -104.65],
  ['91182', 21.32, -157.93], ['76680', 19.43, -99.13], ['84628', -12.0, -77.12], ['83743', -22.9, -43.17], ['87582', -34.57, -58.42],
];
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
async function sunshineFit() {
  const xs: number[] = [], ys: number[] = [];
  for (const [id, lat, lon] of SUN_STATIONS) {
    const file = await download(`https://bulk.meteostat.net/v2/normals/${id}.csv.gz`, `meteostat_${id}.csv.gz`).catch(() => null);
    const cell = landCell(lat, lon);
    if (!file || cell < 0) continue;
    const rows: string[][] = [];
    for await (const l of lines(file)) rows.push(l.split(','));
    // start,end,month,tmin,tmax,prcp,wspd,pres,tsun(min/month); prefer the newest period that reports sunshine
    const period = ['1991', '1981', '1971', '1961'].map(s => rows.filter(r => r[0] === s && r[8])).find(r => r.length === 12);
    for (const r of period ?? []) {
      const m = Number(r[2]) - 1;
      xs.push(grid.cld.mean[m * 259200 + cell] / 100);
      ys.push(Number(r[8]) / 60 / DAYS[m] / dayLength(lat, m));
    }
  }
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const sxy = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0), sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const syy = ys.reduce((s, y) => s + (y - my) ** 2, 0), b = sxy / sxx, a = my - b * mx;
  console.log(`sunshine fit: share = ${a.toFixed(3)} ${b.toFixed(3)} x cloud, R² ${((sxy * sxy) / (sxx * syy)).toFixed(2)}, ${n / 12} stations`);
  return { a, b };
}
const SUN = await sunshineFit();

// Sea temperature near a point = mean of ERSST cells within SST_RADIUS_KM, or null inland.
function seaTemp(lat: number, lon: number, m: number) {
  let s = 0, n = 0;
  for (let r = 0; r < 89; r++) {
    const clat = -88 + r * 2;
    if (Math.abs(clat - lat) > 3) continue;
    for (let c = 0; c < 180; c++) {
      const v = sst.mean[(m * 89 + r) * 180 + c];
      if (!Number.isNaN(v) && km(lat, lon, clat, c * 2) <= SST_RADIUS_KM) { s += v; n++; }
    }
  }
  return n ? s / n : null;
}

const fixesByLat = new Map<number, number[][]>();
for (const f of fixes) { const k = Math.floor(f[0]); if (!fixesByLat.has(k)) fixesByLat.set(k, []); fixesByLat.get(k)!.push(f); }
function stormShare(lat: number, lon: number) {
  const hit = Array.from({ length: 12 }, () => new Set<number>());
  for (let k = Math.floor(lat) - 3; k <= Math.floor(lat) + 3; k++)
    for (const [flat, flon, y, m] of fixesByLat.get(k) ?? []) if (km(lat, lon, flat, flon) <= STORM_RADIUS_KM) hit[m].add(y);
  return hit.map(s => s.size / YEARS);
}

// Population-weighted normals over a set of places.
function normals(pts: Place[]): Normal[] | null {
  const used = pts.map(p => ({ ...p, cell: landCell(p.lat, p.lon) })).filter(p => p.cell >= 0);
  if (!used.length) return null;
  const W = used.reduce((s, p) => s + p.w, 0);
  const avg = (f: (p: (typeof used)[number]) => number) => used.reduce((s, p) => s + p.w * f(p), 0) / W;
  const storm = used.map(p => stormShare(p.lat, p.lon));
  return Array.from({ length: 12 }, (_, m) => {
    const at = (v: (typeof VARS)[number]) => (p: (typeof used)[number]) => grid[v].mean[m * 259200 + p.cell];
    const tmax = avg(at('tmx')), tmin = avg(at('tmn')), vap = avg(at('vap'));
    const seas = used.map(p => ({ w: p.w, t: seaTemp(p.lat, p.lon, m) })).filter(s => s.t !== null);
    const sw = seas.reduce((s, x) => s + x.w, 0);
    return {
      tmax, tmin, precip: avg(at('pre')), wetDays: avg(at('wet')), dew: dewPoint(vap),
      rh: Math.min(100, (100 * vap) / satVap((tmax + tmin) / 2)),
      // ponytail: one global linear cloud->sunshine fit; per-climate-zone fits if station checks show regional bias.
      sun: avg(p => Math.min(1, Math.max(0, SUN.a + SUN.b * grid.cld.mean[m * 259200 + p.cell] / 100)) * dayLength(p.lat, m)),
      sst: sw ? seas.reduce((s, x) => s + x.w * x.t!, 0) / sw : null,
      storm: storm.reduce((s, sh, i) => s + used[i].w * sh[m], 0) / W,
    };
  });
}

const fields = (n: Normal[]) => {
  const r = (k: keyof Normal, d = 0) => n.map(x => Math.round((x[k] as number) * 10 ** d) / 10 ** d);
  return {
    tmax: r('tmax'), tmin: r('tmin'), precip: r('precip'), wetDays: r('wetDays'), rh: r('rh'), dew: r('dew'), sun: r('sun', 1),
    ...(n.every(x => x.sst !== null) && { sst: r('sst') }),
    storm: r('storm', 2), score: n.map(comfort),
  };
};

const placeList = places.map((p: any) => ({
  code: CODE_FIX[p.sov_a3] ?? CODE_FIX[p.adm0_a3] ?? p.iso_a2, adm0: p.adm0_a3, name: p.adm0name,
  cap: p.adm0cap === 1, lat: p.latitude, lon: p.longitude, w: Math.max(p.pop_max, 1000),
})).filter((p: any) => /^[A-Z]{2}$/.test(p.code));

const countries: Record<string, any> = {};
const missing: string[] = [];
for (const code of [...new Set<string>(placeList.map((p: any) => p.code))].sort()) {
  const pts = placeList.filter((p: any) => p.code === code);
  const n = normals(pts);
  if (!n) { missing.push(code); continue; }
  countries[code] = { name: (pts.find((p: any) => p.cap) ?? pts[0]).name, ...fields(n) };
}

let regionCount = 0;
for (const f of admin1.filter((f: any) => REGION_COUNTRIES.includes(f.properties.adm0_a3))) {
  const p = f.properties, code = p.iso_a2, key = /^[A-Z]{2}-\w+$/.test(p.iso_3166_2) ? p.iso_3166_2 : p.adm1_code;
  const pts = placeList.filter((x: any) => x.adm0 === p.adm0_a3 && inside(x.lon, x.lat, f.geometry));
  const n = normals(pts.length ? pts : [{ lat: p.latitude, lon: p.longitude, w: 1 }]);
  if (!n || !countries[code]) { missing.push(key); continue; }
  (countries[code].regions ??= {})[key] = { name: p.name, ...fields(n) };
  regionCount++;
}

// ---- write ----
const header = {
  version: 1, period: `${Y0}-${Y1}`,
  attribution: 'CRU TS 4.09 (Climatic Research Unit, University of East Anglia, and Met Office; Open Government Licence); NOAA ERSST v5; NOAA IBTrACS v04r01; Natural Earth; sunshine calibrated on Meteostat station normals',
  scoring: { version: 1, best: SCORE.best, okay: SCORE.okay },
  units: { tmax: '°C', tmin: '°C', precip: 'mm/month', wetDays: 'days/month', rh: '%', dew: '°C', sun: 'h/day (from cloud cover, fitted to station sunshine)', sst: '°C', storm: 'share of years', score: '0-100' },
};
const body = Object.entries(countries).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n');
const json = `${JSON.stringify(header).slice(0, -1)},"countries":{\n${body}\n}}\n`;
JSON.parse(json);
mkdirSync(new URL('.', OUT), { recursive: true });
writeFileSync(OUT, json);
console.log(`wrote ${OUT.pathname}: ${Object.keys(countries).length} countries, ${regionCount} regions, ${json.length} B raw, ${gzipSync(json).length} B gzip`);
if (missing.length) console.log(`no land data for: ${missing.join(' ')}`);

// ---- compare with the hand-curated data ----
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const old = JSON.parse(readFileSync(new URL('../public/data/countries_old.json', import.meta.url), 'utf8'));
let agree = 0, total = 0;
const diffs: [string, number, number][] = [];
for (const c of old) {
  const n = countries[c.code];
  if (!n) { console.log(`not in climate.json: ${c.code}`); continue; }
  let d = 0, a = 0;
  MONTHS.forEach((m, i) => { d += Math.abs(n.tmax[i] - c.monthlyData[m].avgDayTemp); a += +(label(n.score[i]) === c.monthlyData[m].bestTime); });
  agree += a; total += 12; diffs.push([c.code, d / 12, a]);
}
console.log(`vs countries_old.json: labels agree ${agree}/${total} (${Math.round((100 * agree) / total)}%), mean |Δ day high| ${(diffs.reduce((s, d) => s + d[1], 0) / diffs.length).toFixed(1)} °C`);
console.log('largest day-high gaps:', diffs.sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c, d, a]) => `${c} ${d.toFixed(1)}°C ${a}/12`).join(', '));
