// Validate data/ and write compact static assets to public/data/v1/. `--check` only validates.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadData, visaByPassport } from './data';
import type { RegionFile } from '../src/lib/data';

const { registry, climate, regions, visa } = loadData();
const passports = visaByPassport(visa);
// One file per country, so a country page downloads only its own regions.
const byCountry = new Map<string, RegionFile>();
for (const [code, { country, name, monthlyData }] of Object.entries(regions)) {
  if (!byCountry.has(country)) byCountry.set(country, []);
  byCountry.get(country)!.push({ code, name, monthlyData });
}
console.log(`data/ is valid: ${registry.length} countries, ${Object.keys(climate).length} with climate, ${passports.size} passports, ${Object.keys(regions).length} regions in ${byCountry.size} countries`);
if (process.argv.includes('--check')) process.exit(0);

const out = 'public/data/v1';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/visa`, { recursive: true });
mkdirSync(`${out}/regions`, { recursive: true });
const write = (path: string, data: unknown) => writeFileSync(`${out}/${path}`, JSON.stringify(data));

write('countries.json', registry.map(c => ({
  ...c,
  ...(passports.has(c.iso3) && { passport: true }),
  ...(byCountry.has(c.iso2) && { regions: true }),
})));
write('climate.json', climate);
for (const [iso3, file] of passports) write(`visa/${iso3}.json`, file);
const iso3Of = new Map(registry.map(c => [c.iso2, c.iso3]));
for (const [iso2, file] of byCountry) write(`regions/${iso3Of.get(iso2)}.json`, file.sort((a, b) => a.name.localeCompare(b.name)));
console.log(`Wrote ${out}/ (countries.json, climate.json, ${passports.size} visa files, ${byCountry.size} region files)`);
