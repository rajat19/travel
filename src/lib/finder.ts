// Where-to-go finder (#5): URL state, hard filters, ranking and weather twins. Pure; scripts/check_finder.ts runs it.
import type { CountryData, MonthData } from '@/types';
import { MONTHS, type VisaFile } from './data';
import { intersect } from './passport';

/** Entry types the finder can accept ('sticker' = visa required). 'none' (no admission) is never one of them. */
export type VisaOk = 'free' | 'voa' | 'evisa' | 'sticker';
export const VISA_OK: VisaOk[] = ['free', 'voa', 'evisa', 'sticker'];
const DEFAULT_VISA: VisaOk[] = ['free', 'voa', 'evisa']; // visa required stays opt-in

// UN M49 continents, with the Americas split at Panama/Colombia. Cyprus goes with Europe, where travellers look for it.
export const CONTINENTS = { af: 'Africa', as: 'Asia', eu: 'Europe', na: 'North America', sa: 'South America', oc: 'Oceania' } as const;
export type Continent = keyof typeof CONTINENTS;
const CONTINENT_CODES: Record<Continent, string> = {
  af: 'AO BI BJ BF BW CF CI CM CD CG KM CV DJ DZ EG ER EH ET GA GH GN GM GW GQ IO KE LR LY LS MA MG ML MZ MR MU MW NA NE NG RW SD SN SH SL SO SS ST SZ SC TD TF TG TN TZ UG ZA ZM ZW',
  as: 'AF AE AM AZ BD BH BN BT CN GE HK ID IN IR IQ IL JO JP KZ KG KH KR KW LA LB LK MO MM MN MV MY NP OM PK PH KP PS QA SA SG SY TH TJ TM TL TR TW UZ VN YE',
  eu: 'AX AL AD AT BE BG BA BY CH CY CZ DE DK ES EE FI FR FO GB GG GR HR HU IM IE IS IT JE LI LT LU LV MC MD MK MT ME NL NO PL PT RO RU SM RS SK SI SE UA VA XK',
  na: 'AW AI AG BS BL BZ BM BB CA CR CU CW KY DM DO GD GL GT HN HT JM KN LC MF MX MS NI PA PR PM SV SX TC TT US VC VG VI',
  sa: 'AR BO BR CL CO EC FK GS GY PE PY SR UY VE',
  oc: 'AS AU CK FJ FM GU HM KI MH MP NC NF NU NR NZ PN PW PG PF SB TO TV VU WF WS',
};
const CONTINENT_OF = new Map(Object.entries(CONTINENT_CODES).flatMap(([k, s]) => s.split(' ').map((iso2) => [iso2, k as Continent])));
export const continentOf = (iso2: string) => CONTINENT_OF.get(iso2);

export interface Finder {
  months: number[]; // 1-12; empty = follow the year dial
  tempMin: number; tempMax: number; // average daytime high, °C
  rainMax: number | null; rainUnit: 'mm' | 'days'; // mm per month, or days with >= 1 mm
  humidityMax: number | null; // %
  visa: VisaOk[]; // accepted entry types; only applies once a passport is picked
  minDays: number; // minimum visa-free stay, 0 = any
  continent: Continent | null;
  twin: { country: string; from: number; to: number } | null; // iso3, months 1-12
}

export const DEFAULT_FINDER: Finder = {
  months: [], tempMin: 18, tempMax: 30, rainMax: null, rainUnit: 'mm', humidityMax: null, visa: DEFAULT_VISA, minDays: 0, continent: null, twin: null,
};
export const TEMP_RANGE = [-10, 40] as const;

const int = (q: URLSearchParams, k: string, lo: number, hi: number) => {
  const s = q.get(k);
  const n = s ? Math.round(Number(s)) : Number.NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};
const month = (q: URLSearchParams, k: string) => int(q, k, 1, 12);

/**
 * Finder params all start with `f`: f=1 (open), fm=3.4 (months), flo/fhi (°C), frain (mm) or fwet (days or `any`), fhum (%),
 * fv=free.voa.sticker (visa types, written when not the default three), fd (visa-free days), freg (continent), fw/fwa/fwb (twin country, from and to month).
 * Unknown or broken values fall back to the defaults. Returns null when the finder is closed.
 */
export const readFinder = (q: URLSearchParams): Finder | null => {
  if (!q.has('f')) return null;
  const d = DEFAULT_FINDER;
  const months = [...new Set((q.get('fm') ?? '').split('.').map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= 12).sort((a, b) => a - b);
  const a = int(q, 'flo', ...TEMP_RANGE) ?? d.tempMin, b = int(q, 'fhi', ...TEMP_RANGE) ?? d.tempMax;
  const visa = VISA_OK.filter((v) => (q.get('fv') ?? '').split('.').includes(v));
  const reg = q.get('freg');
  const tw = q.get('fw');
  return {
    months,
    tempMin: Math.min(a, b), tempMax: Math.max(a, b),
    // fwet=any keeps the rainy-days unit with no limit.
    rainMax: q.has('fwet') ? int(q, 'fwet', 0, 31) : int(q, 'frain', 0, 2000), rainUnit: q.has('fwet') ? 'days' : 'mm',
    humidityMax: int(q, 'fhum', 0, 100),
    visa: visa.length ? visa : d.visa,
    minDays: int(q, 'fd', 0, 365) ?? 0,
    continent: reg && reg in CONTINENTS ? (reg as Continent) : null,
    twin: tw ? { country: tw.toUpperCase(), from: month(q, 'fwa') ?? 1, to: month(q, 'fwb') ?? 1 } : null,
  };
};

/** Every finder param, '' where it is at its default (the caller deletes those). `null` closes the finder. */
export const writeFinder = (f: Finder | null): Record<string, string> => {
  const s = (v: number | null, def: number | null) => (v === def ? '' : String(v));
  const rain = f?.rainMax ?? null;
  return {
    f: f ? '1' : '',
    fm: f?.months.join('.') ?? '',
    flo: f ? s(f.tempMin, DEFAULT_FINDER.tempMin) : '',
    fhi: f ? s(f.tempMax, DEFAULT_FINDER.tempMax) : '',
    frain: f?.rainUnit === 'mm' ? s(rain, null) : '',
    fwet: f?.rainUnit === 'days' ? String(rain ?? 'any') : '',
    fhum: s(f?.humidityMax ?? null, null),
    fv: f && f.visa.join('.') !== DEFAULT_VISA.join('.') ? f.visa.join('.') : '',
    fd: s(f?.minDays || null, null),
    freg: f?.continent ?? '',
    fw: f?.twin?.country ?? '',
    fwa: f?.twin ? String(f.twin.from) : '',
    fwb: f?.twin ? String(f.twin.to) : '',
  };
};

export interface Pick {
  country: CountryData;
  iso3: string;
  month: number; // the best of the chosen months that fits
  d: MonthData;
  visa?: VisaOk | 'home';
  days?: number; // visa-free days, when the dataset gives them
}

const iso3Of = (c: CountryData) => c.alternativeCodes?.alpha3 ?? c.code;

/** Hard filters on one month's climate. Missing data never passes a filter that needs it. */
export const fitsWeather = (d: MonthData, f: Finder) =>
  d.avgDayTemp >= f.tempMin && d.avgDayTemp <= f.tempMax
  && (f.rainMax === null || ((f.rainUnit === 'mm' ? d.rainfall : d.wetDays) ?? Infinity) <= f.rainMax)
  && (f.humidityMax === null || (d.humidity ?? Infinity) <= f.humidityMax);

/** Entry for one destination, or null when the passport's rules rule it out. No visa file = no visa filter. */
export const fitsVisa = (iso3: string, f: Finder, v?: VisaFile): Pick['visa'] | undefined | null => {
  if (!v) return undefined;
  if (iso3 === v.passport) return 'home';
  const kind = v.requirements[iso3] as VisaOk;
  if (!f.visa.includes(kind)) return null; // no admission (and no data) is never an accepted type, so it always fails
  // A visa-free entry without a stated limit passes the minimum (the dataset leaves it out for open borders).
  if (kind === 'free' && f.minDays && (v.days[iso3] ?? Infinity) < f.minDays) return null;
  return kind;
};

/**
 * Two passports travelling together (p2): the map's `intersect` (the weaker entry per destination) plus the shorter
 * visa-free stay. Its passport matches no country, so no destination counts as home for both.
 */
export const together = (a: VisaFile, b: VisaFile): VisaFile => {
  const requirements = intersect(a, b);
  const days: Record<string, number> = {};
  for (const dest of Object.keys(requirements)) {
    const stay = Math.min(a.days[dest] ?? Infinity, b.days[dest] ?? Infinity);
    if (requirements[dest] === 'free' && stay < Infinity) days[dest] = stay;
  }
  return { passport: `${a.passport}+${b.passport}`, requirements, days };
};

/** The ranking, in one place: comfort score of the best fitting month, then sunshine, then name. RANKING explains it in the UI. */
const rank = (a: Pick, b: Pick) => (b.d.score ?? 0) - (a.d.score ?? 0) || (b.d.sunshine ?? 0) - (a.d.sunshine ?? 0) || a.country.name.localeCompare(b.country.name);
export const RANKING = 'Every place that passes all your filters is ranked by its comfort score (0–100) in the best of your months. '
  + 'The score starts at 100 and loses points for days under 20°C or over 30°C, more than 60 mm of rain, muggy air (dew point over 18°C), '
  + 'under 6 hours of sun and tropical-storm risk (1991–2020 averages). Ties go to the sunnier place. '
  + 'Filters are must-haves: a place that misses one is dimmed on the map.';

export const findPicks = (countries: CountryData[], f: Finder, months: number[], visa?: VisaFile): Pick[] => {
  const out: Pick[] = [];
  for (const country of countries) {
    const iso3 = iso3Of(country);
    if (f.continent && continentOf(country.code) !== f.continent) continue;
    const entry = fitsVisa(iso3, f, visa);
    if (entry === null) continue;
    let best: Pick | undefined;
    for (const m of months) {
      const d = country.monthlyData[MONTHS[m - 1]];
      if (!d || !fitsWeather(d, f)) continue;
      const p: Pick = { country, iso3, month: m, d, visa: entry, days: entry === 'free' ? visa?.days[iso3] : undefined };
      if (!best || rank(p, best) < 0) best = p;
    }
    if (best) out.push(best);
  }
  return out.sort(rank);
};

const VISA_WORD: Record<VisaOk | 'home', string> = { home: 'your passport', free: 'visa-free', voa: 'visa on arrival', evisa: 'eVisa', sticker: 'visa required' };

/** "Apr: 27°C, dry, visa-free 30 days". The month shows only when several were chosen. */
export const whyLine = (p: Pick, f: Finder, showMonth: boolean) => {
  const { d } = p;
  const parts = [`${d.avgDayTemp}°C`];
  if (d.rainfall < 25) parts.push('dry');
  else parts.push(f.rainUnit === 'days' && d.wetDays !== undefined ? `${d.wetDays} rainy days` : `${d.rainfall} mm rain`);
  if (f.humidityMax !== null && d.humidity !== undefined) parts.push(`${d.humidity}% humidity`);
  if (p.visa) parts.push(p.visa === 'free' && p.days ? `visa-free ${p.days} days` : VISA_WORD[p.visa]);
  return `${showMonth ? `${MONTHS[p.month - 1].slice(0, 3)}: ` : ''}${parts.join(', ')}`;
};

// Weather twin features. Rain is square-rooted so a monsoon month doesn't drown out the rest.
const FEATURES: ((d: MonthData) => number | undefined)[] = [
  (d) => d.avgDayTemp, (d) => d.avgNightTemp, (d) => Math.sqrt(d.rainfall), (d) => d.humidity, (d) => d.sunshine,
];

export interface Twin { country: CountryData; iso3: string; d: MonthData; distance: number }

/**
 * Nearest neighbours: z-score each feature over every country-month, then rank `to`-month climates by RMS distance
 * from the source (over the features both have). 234 x 12 cells, so this runs in the browser on demand.
 */
export const findTwins = (countries: CountryData[], source: string, from: number, to: number, n = 5): Twin[] => {
  const src = countries.find((c) => iso3Of(c) === source)?.monthlyData[MONTHS[from - 1]];
  if (!src) return [];
  const cells = countries.flatMap((c) => MONTHS.map((k) => c.monthlyData[k]).filter(Boolean));
  const stats = FEATURES.map((g) => {
    const xs = cells.map(g).filter((x): x is number => Number.isFinite(x));
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    return { mean, sd: Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length) || 1 };
  });
  const vec = (d: MonthData) => FEATURES.map((g, i) => (g(d) - stats[i].mean) / stats[i].sd);
  const a = vec(src);
  const dist = (b: number[]) => {
    const sq = a.flatMap((x, i) => (Number.isFinite(x) && Number.isFinite(b[i]) ? [(x - b[i]) ** 2] : []));
    return sq.length ? Math.sqrt(sq.reduce((s, x) => s + x, 0) / sq.length) : Infinity;
  };
  return countries
    .filter((c) => iso3Of(c) !== source && c.monthlyData[MONTHS[to - 1]])
    .map((c) => { const d = c.monthlyData[MONTHS[to - 1]]; return { country: c, iso3: iso3Of(c), d, distance: dist(vec(d)) }; })
    .sort((x, y) => x.distance - y.distance)
    .slice(0, n);
};
