/**
 * Research prototype for rajat19/travel#3. Not used by the app.
 *
 * Pulls ERA5 daily data for sample points from the Open-Meteo Historical API, builds monthly
 * normals, scores every month with the comfort score from docs/research/climate-data.md and
 * compares the result with public/data/countries_old.json.
 *
 *   node scripts/research/climate_prototype.ts     (Node >= 22.18 strips the types; or `npx tsx ...`)
 *
 * Sources: Open-Meteo `era5_seamless` (ERA5-Land temperature/dew point + ERA5 rain/sunshine,
 * Copernicus C3S, CC BY 4.0) and IBTrACS v04r01 (NOAA NCEI, public domain).
 * Downloads are cached in the OS temp dir, so re-runs are instant and stay inside the free API limits.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';

// ponytail: 10 years, because a 30-year daily request weighs ~780 Open-Meteo calls (over the 600/min
// free cap). Production reads 1991-2020 from Open-Meteo's S3 mirror, which has no rate limit.
const START = 2011, END = 2020;
const STORM_START = 1991, STORM_END = 2020; // cyclones are rare, so use 30 years
const STORM_RADIUS_KM = 300;
const CACHE = join(tmpdir(), 'wanderer-climate-cache');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Every knob of the comfort score. Score = 100 minus penalties, clamped to 0..100.
const SCORE = {
  coldBelow: 20, coldPerDeg: 4.5, // average daytime high (°C)
  hotAbove: 30, hotPerDeg: 8,
  tempMax: 70,
  rainFrom: 60, rainPerMm: 0.19, rainMax: 45, // mm per month
  dewFrom: 18, dewPerDeg: 4, dewMax: 25, // dew point (°C): muggy above 18
  sunBelow: 6, sunPerHour: 5, sunMax: 25, // sunshine hours per day
  stormPerProb: 60, stormMax: 30, // share of years with a >=34 kt storm within STORM_RADIUS_KM
  best: 70, okay: 45,
};

type Point = { name: string; lat: number; lon: number; pop: number }; // pop: metro, millions (rough weights)
type Normal = { tmax: number; tmin: number; precip: number; wetDays: number; dew: number; rh: number; sun: number; storm: number };
const KEYS = ['tmax', 'tmin', 'precip', 'wetDays', 'dew', 'rh', 'sun', 'storm'] as const;

const DELHI = { name: 'Delhi', lat: 28.61, lon: 77.21, pop: 33 };
const KOCHI = { name: 'Kochi', lat: 9.97, lon: 76.28, pop: 3.3 };
const PLACES: { code: string; label: string; region?: string; iso2?: string; points: Point[] }[] = [
  { code: 'IN', label: 'India north (Delhi)', region: 'Northern Plains', iso2: 'IN-DL', points: [DELHI] },
  { code: 'IN', label: 'India south (Kochi)', region: 'Southern Coast', iso2: 'IN-KL', points: [KOCHI] },
  { code: 'IN', label: 'India, pop-weighted', points: [DELHI, KOCHI, { name: 'Mumbai', lat: 19.08, lon: 72.88, pop: 21 }, { name: 'Kolkata', lat: 22.57, lon: 88.36, pop: 15 }, { name: 'Bengaluru', lat: 12.97, lon: 77.59, pop: 14 }] },
  { code: 'JP', label: 'Japan, pop-weighted', points: [{ name: 'Tokyo', lat: 35.68, lon: 139.69, pop: 37 }, { name: 'Osaka', lat: 34.69, lon: 135.5, pop: 19 }] },
  { code: 'BR', label: 'Brazil, pop-weighted', points: [{ name: 'Sao Paulo', lat: -23.55, lon: -46.63, pop: 22 }, { name: 'Rio de Janeiro', lat: -22.91, lon: -43.17, pop: 13.6 }, { name: 'Brasilia', lat: -15.79, lon: -47.88, pop: 4.8 }] },
  { code: 'BR', label: 'Brazil, centroid only', points: [{ name: 'centroid', lat: -14.24, lon: -51.93, pop: 1 }] },
  { code: 'NO', label: 'Norway, pop-weighted', points: [{ name: 'Oslo', lat: 59.91, lon: 10.75, pop: 1.1 }, { name: 'Bergen', lat: 60.39, lon: 5.32, pop: 0.45 }] },
  { code: 'TH', label: 'Thailand, pop-weighted', points: [{ name: 'Bangkok', lat: 13.76, lon: 100.5, pop: 11 }, { name: 'Chiang Mai', lat: 18.79, lon: 98.98, pop: 1.2 }, { name: 'Phuket', lat: 7.88, lon: 98.39, pop: 0.4 }] },
];

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const ramp = (x: number, from: number, per: number, max: number) => Math.min(max, Math.max(0, x - from) * per);
const r1 = (x: number) => Math.round(x * 10) / 10;

async function cached<T>(name: string, load: () => Promise<T>): Promise<T> {
  const file = join(CACHE, name);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const data = await load();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(data));
  return data;
}

const DAILY = 'temperature_2m_max,temperature_2m_min,precipitation_sum,dew_point_2m_mean,relative_humidity_2m_mean,sunshine_duration';
const daily = (p: Point) => cached(`om_${p.lat}_${p.lon}_${START}_${END}.json`, async () => {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${p.lat}&longitude=${p.lon}` +
    `&start_date=${START}-01-01&end_date=${END}-12-31&daily=${DAILY}&models=era5_seamless&timezone=auto`;
  for (;;) {
    console.error(`fetching ${p.name}...`);
    const res = await fetch(url);
    if (res.status === 429) { console.error('  rate limited, waiting 65 s'); await sleep(65_000); continue; }
    if (!res.ok) throw new Error(`${p.name}: ${res.status} ${await res.text()}`);
    const json = (await res.json()).daily;
    await sleep(30_000); // each request weighs ~260 calls; two per minute stays under the 600/min cap
    return json;
  }
});

function normals(d: Record<string, (number | null)[]> & { time: string[] }): Normal[] {
  const acc = MONTHS.map(() => ({ n: 0, tmax: 0, tmin: 0, precip: 0, wetDays: 0, dew: 0, rh: 0, sun: 0 }));
  d.time.forEach((t, i) => {
    const v = DAILY.split(',').map(k => d[k][i]);
    if (v.some(x => x == null)) return;
    const [tmax, tmin, precip, dew, rh, sun] = v as number[];
    const a = acc[Number(t.slice(5, 7)) - 1];
    a.n++; a.tmax += tmax; a.tmin += tmin; a.precip += precip; a.wetDays += precip >= 1 ? 1 : 0;
    a.dew += dew; a.rh += rh; a.sun += sun / 3600;
  });
  const years = END - START + 1;
  return acc.map(a => ({ tmax: a.tmax / a.n, tmin: a.tmin / a.n, precip: a.precip / years, wetDays: a.wetDays / years, dew: a.dew / a.n, rh: a.rh / a.n, sun: a.sun / a.n, storm: 0 }));
}

// [year, month, lat, lon] of every 6-hourly track point at tropical-storm strength (>= 34 kt).
const storms = () => cached(`ibtracs_${STORM_START}_${STORM_END}.json`, async () => {
  console.error('downloading IBTrACS since1980 (~146 MB, once)...');
  const res = await fetch('https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.since1980.list.v04r01.csv');
  if (!res.ok || !res.body) throw new Error(`IBTrACS: ${res.status}`);
  const rows: number[][] = [];
  let col: Record<string, number> | undefined;
  for await (const line of createInterface({ input: Readable.fromWeb(res.body as any) })) {
    const f = line.split(',');
    if (!col) { col = Object.fromEntries(f.map((h, i) => [h, i])); continue; }
    const time = f[col.ISO_TIME], year = Number(time.slice(0, 4));
    if (!(year >= STORM_START && year <= STORM_END)) continue; // also drops the units row
    if (!['00', '06', '12', '18'].includes(time.slice(11, 13))) continue;
    if (Math.max(Number(f[col.WMO_WIND]) || 0, Number(f[col.USA_WIND]) || 0) < 34) continue;
    rows.push([year, Number(time.slice(5, 7)), Number(f[col.LAT]), Number(f[col.LON])]);
  }
  return rows;
});

function km(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180, a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

function stormProb(p: Point, track: number[][]) {
  const hit = MONTHS.map(() => new Set<number>());
  for (const [y, m, lat, lon] of track) if (km(p.lat, p.lon, lat, lon) <= STORM_RADIUS_KM) hit[m - 1].add(y);
  return hit.map(s => s.size / (STORM_END - STORM_START + 1));
}

function comfort(n: Normal) {
  const pen = {
    cold: ramp(-n.tmax, -SCORE.coldBelow, SCORE.coldPerDeg, SCORE.tempMax),
    heat: ramp(n.tmax, SCORE.hotAbove, SCORE.hotPerDeg, SCORE.tempMax),
    rain: ramp(n.precip, SCORE.rainFrom, SCORE.rainPerMm, SCORE.rainMax),
    humid: ramp(n.dew, SCORE.dewFrom, SCORE.dewPerDeg, SCORE.dewMax),
    dark: ramp(-n.sun, -SCORE.sunBelow, SCORE.sunPerHour, SCORE.sunMax),
    storm: Math.min(SCORE.stormMax, n.storm * SCORE.stormPerProb),
  };
  const score = Math.round(Math.max(0, 100 - Object.values(pen).reduce((a, b) => a + b, 0)));
  const label = score >= SCORE.best ? 'best' : score >= SCORE.okay ? 'okay' : 'avoid';
  const why = Object.entries(pen).filter(([, v]) => v >= 5).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} -${Math.round(v)}`).join(', ');
  return { score, label, why };
}

// ---- run ----
// Self-check against the doc's worked example: Delhi in May is dry and sunny but 39.5 °C, so "avoid".
const delhiMay = comfort({ tmax: 39.5, tmin: 25.1, precip: 16, wetDays: 5, dew: 13, rh: 35, sun: 12.6, storm: 0 });
assert.deepEqual([delhiMay.score, delhiMay.label], [30, 'avoid']);

const old =JSON.parse(readFileSync(new URL('../../public/data/countries_old.json', import.meta.url), 'utf8'));
const track = await storms();
const sample: Record<string, any> = {};
const summary: string[] = [];
const pad = (s: unknown, n: number) => String(s).padStart(n);

for (const place of PLACES) {
  const parts = [];
  for (const p of place.points) {
    const m = normals(await daily(p));
    stormProb(p, track).forEach((s, i) => (m[i].storm = s));
    parts.push({ w: p.pop, m });
  }
  const W = parts.reduce((s, p) => s + p.w, 0);
  const norm: Normal[] = MONTHS.map((_, i) => Object.fromEntries(KEYS.map(k => [k, parts.reduce((s, p) => s + p.w * p.m[i][k], 0) / W])) as Normal);
  const country = old.find((c: any) => c.code === place.code);
  const ref = place.region ? country.regions.find((r: any) => r.name === place.region).monthlyData : country.monthlyData;

  console.log(`\n== ${place.label} [${place.points.map(p => p.name).join(', ')}]  ERA5 ${START}-${END} vs countries_old.json${place.region ? ` region "${place.region}"` : ''}`);
  console.log('mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties');
  let agree = 0, dDay = 0, dNight = 0, rainNew = 0, rainOld = 0;
  const scores: number[] = [];
  norm.forEach((n, i) => {
    const o = ref[MONTHS[i]], c = comfort(n);
    agree += +(c.label === o.bestTime); dDay += Math.abs(n.tmax - o.avgDayTemp); dNight += Math.abs(n.tmin - o.avgNightTemp);
    rainNew += n.precip; rainOld += o.rainfall; scores.push(c.score);
    console.log(`${MONTHS[i].slice(0, 3)} ${pad(r1(n.tmax), 6)} ${pad(`(${o.avgDayTemp})`, 4)} ${pad(r1(n.tmin), 6)} ${pad(`(${o.avgNightTemp})`, 4)}  ` +
      `${pad(Math.round(n.precip), 7)} ${pad(`(${o.rainfall})`, 5)}  ${pad(Math.round(n.wetDays), 3)} ${pad(Math.round(n.dew), 4)} ${pad(Math.round(n.rh), 3)} ` +
      `${pad(r1(n.sun), 4)} ${pad(n.storm.toFixed(2), 5)}  ${pad(c.score, 5)}  ${c.label.padEnd(5)} ${`(${o.bestTime})`.padEnd(8)} ${c.label === o.bestTime ? ' ' : '*'} ${c.why}`);
  });
  summary.push(`${place.label.padEnd(26)} ${pad(`${agree}/12`, 5)} ${pad(r1(dDay / 12), 7)} ${pad(r1(dNight / 12), 8)} ${pad(`${r1(rainNew / rainOld)}x`, 8)}`);

  // Build the proposed public/data/v1/climate.json shape (see the doc) to measure its size.
  const fields = {
    tmax: norm.map(n => Math.round(n.tmax)), tmin: norm.map(n => Math.round(n.tmin)), precip: norm.map(n => Math.round(n.precip)),
    wetDays: norm.map(n => Math.round(n.wetDays)), rh: norm.map(n => Math.round(n.rh)), dew: norm.map(n => Math.round(n.dew)),
    sun: norm.map(n => r1(n.sun)), storm: norm.map(n => Math.round(n.storm * 100) / 100), score: scores,
  };
  if (place.label.includes('centroid')) continue;
  if (place.iso2) (sample[place.code] ??= { regions: {} }).regions[place.iso2] = { name: place.points[0].name, ...fields };
  else sample[place.code] = { ...fields, ...(sample[place.code]?.regions && { regions: sample[place.code].regions }) };
}

console.log('\n== Summary (labels: computed vs hand/LLM bestTime; deltas vs countries_old.json)');
console.log('place                      agree  |dDay|  |dNight|  rain new/old');
summary.forEach(s => console.log(s));

const doc = { version: 1, period: `${START}-${END}`, countries: sample };
const json = JSON.stringify(doc);
const countries = Object.keys(sample).length;
const out = join(CACHE, 'climate.sample.json');
writeFileSync(out, JSON.stringify(doc, null, 2));
console.log(`\nv1 sample: ${countries} countries + 2 regions = ${json.length} B raw, ${gzipSync(json).length} B gzip -> ${out}`);
