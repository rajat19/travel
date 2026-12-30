// One-off: dump the Firestore `countries` collection into data/ (the source of truth since #2).
// Writes data/climate.json and merges centroids/aliases into data/countries.json.
// Usage: node --import tsx scripts/export_firestore.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import { MONTHS, type ClimateFile, type CountryEntry } from '../src/lib/data';
import type { CountryData, MonthData } from '../src/types';

const snap = await getDocs(collection(db, 'countries'));
const docs = snap.docs.map(d => d.data() as CountryData);
console.log(`Fetched ${docs.length} countries from Firestore`);

const registry: CountryEntry[] = JSON.parse(readFileSync('data/countries.json', 'utf8'));
// Stable month and field order keeps diffs readable.
const months = (m: CountryData['monthlyData']) => Object.fromEntries(MONTHS.map(k => {
  const { avgDayTemp, avgNightTemp, rainfall, description, bestTime }: MonthData = m[k];
  return [k, { avgDayTemp, avgNightTemp, rainfall, description, bestTime }];
}));

const climate: ClimateFile = {};
for (const c of docs) {
  const iso2 = c.code === 'CS' ? 'RS' : c.code; // "Serbia and Montenegro": its coordinates are Serbia's
  const entry = registry.find(r => r.iso2 === iso2);
  if (!entry) throw new Error(`No registry entry for ${c.code} (${c.name})`);
  climate[iso2] = {
    monthlyData: months(c.monthlyData),
    ...(c.regions && { regions: c.regions.map(r => ({ ...r, monthlyData: months(r.monthlyData) })) }),
  };
  entry.centroid = c.coordinates;
  const aliases = [...(entry.aliases ?? []), c.name, ...(c.alternativeCodes?.commonNames ?? [])];
  const unique = [...new Set(aliases)].filter(a => a !== entry.name);
  if (unique.length) entry.aliases = unique;
}

const sorted = Object.fromEntries(Object.entries(climate).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync('data/climate.json', JSON.stringify(sorted, null, 2) + '\n');
writeFileSync('data/countries.json', JSON.stringify(registry, null, 2) + '\n');
console.log(`Wrote ${Object.keys(sorted).length} climate entries`);
process.exit(0); // Firestore keeps the event loop alive
