// Runtime access to the static data built by scripts/build_data.ts into public/data/v1/.
import type { CountryData } from '@/types';
import type { VisaCategory } from '@/lib/visa';

export type DataCategory = 'temperature' | 'rainfall' | 'bestTime' | 'visa';

/** One row of the countries registry (data/countries.json). */
export interface CountryEntry {
  iso2: string;
  iso3: string;
  numeric?: string; // ISO 3166-1 numeric, 3 digits; Kosovo has none
  name: string;
  aliases?: string[];
  centroid: [number, number]; // [lat, lng]
  passport?: boolean; // added by the build: a visa/{iso3}.json file exists
  regions?: boolean; // added by the build: a regions/{iso3}.json file exists
}

export type ClimateFile = Record<string, Pick<CountryData, 'monthlyData' | 'regions'>>; // keyed by iso2

/** public/data/v1/visa/{ISO3}.json */
export interface VisaFile {
  passport: string;
  requirements: Record<string, VisaCategory>; // destination iso3 -> category
  days: Record<string, number>; // destination iso3 -> visa-free days, when known
}

/** public/data/v1/regions/{ISO3}.json: admin-1 regions (ISO 3166-2 code), sorted by name */
export type RegionFile = { code: string; name: string; monthlyData: CountryData['monthlyData'] }[];

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const getJson = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${import.meta.env.BASE_URL}data/v1/${path}`);
  if (!res.ok) throw new Error(`Failed to load ${path} (HTTP ${res.status})`);
  return res.json().catch(() => { throw new Error(`Failed to load ${path} (not valid JSON)`); });
};

/** Memoise a loader; forget a failed attempt so the next call retries. */
export const once = <T>(load: () => Promise<T>) => {
  let p: Promise<T> | null = null;
  return () => (p ??= load().catch(e => { p = null; throw e; }));
};

let registry: CountryEntry[] = [];
const index = new Map<string, CountryEntry>();
let countries: CountryData[] = [];

export const loadRegistry = once(async () => {
  registry = await getJson<CountryEntry[]>('countries.json');
  // Names first so a short alias can never shadow a code.
  for (const c of registry) for (const n of [c.name, ...(c.aliases ?? [])]) index.set(n.toUpperCase(), c);
  for (const c of registry) for (const code of [c.iso2, c.iso3, c.numeric]) if (code) index.set(code, c);
  return registry;
});

export const loadCountries = once(async () => {
  const [, climate] = await Promise.all([loadRegistry(), getJson<ClimateFile>('climate.json')]);
  countries = Object.entries(climate).map(([iso2, data]) => {
    const c = index.get(iso2)!;
    return {
      name: c.name,
      code: iso2,
      coordinates: c.centroid,
      alternativeCodes: { alpha3: c.iso3, numeric: c.numeric, commonNames: c.aliases },
      ...data,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return countries;
});

const visaFiles = new Map<string, () => Promise<VisaFile>>();
export const loadVisa = (passportIso3: string) => {
  if (!visaFiles.has(passportIso3)) visaFiles.set(passportIso3, once(() => getJson<VisaFile>(`visa/${passportIso3}.json`)));
  return visaFiles.get(passportIso3)!();
};

export const loadRegions = (iso3: string) => getJson<RegionFile>(`regions/${iso3}.json`);

/**
 * Resolve any country identifier (iso2, iso3, numeric as in world-atlas feature ids, name or alias).
 * Sync: returns undefined until loadRegistry() has resolved.
 */
export const findCountry = (id: string | number | undefined): CountryEntry | undefined => {
  if (id === undefined || id === '') return undefined;
  const s = String(id);
  return index.get(/^\d+$/.test(s) ? s.padStart(3, '0') : s.toUpperCase());
};

export const getCountriesData = (): CountryData[] => countries;

/** Map any country identifier to the iso2 code used by the climate data. */
export const mapCountryCode = (countryId: string | undefined): string =>
  findCountry(countryId)?.iso2 ?? countryId ?? '';

export const hasCountryData = (countryId: string, selectedMonth: string): boolean => {
  const code = mapCountryCode(countryId);
  return !!countries.find(c => c.code === code)?.monthlyData[selectedMonth];
};
