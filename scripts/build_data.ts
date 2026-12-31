// Validate data/ and write compact static assets to public/data/v1/. `--check` only validates.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadData, PassportRank, visaByPassport } from './data';
import type { RegionFile } from '../src/lib/data';
import { mobilityScore, rankPassports } from '../src/lib/passport';

const { registry, climate, regions, visa, unlocks, changes, phenomena } = loadData();
const passports = visaByPassport(visa);
// One file per country, so a country page downloads only its own regions.
const byCountry = new Map<string, RegionFile>();
for (const [code, { country, name, monthlyData }] of Object.entries(regions)) {
  if (!byCountry.has(country)) byCountry.set(country, []);
  byCountry.get(country)!.push({ code, name, monthlyData });
}
console.log(`data/ is valid: ${registry.length} countries, ${Object.keys(climate).length} with climate, ${passports.size} passports, ${Object.keys(regions).length} regions in ${byCountry.size} countries, ${phenomena.length} phenomena`);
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
// Ranking needs every passport, and the app loads only one visa file, so it ships as its own small file.
write('passport_rank.json', PassportRank.parse(rankPassports(Object.fromEntries(
  [...passports].map(([iso3, f]) => [iso3, mobilityScore(f.requirements)])))));
write('visa_unlocks.json', unlocks);
write('visa_changes.json', changes); // ponytail: whole history; ship only recent runs if it ever gets big
write('phenomena.json', phenomena);
console.log(`Wrote ${out}/ (countries.json, climate.json, ${passports.size} visa files, ${byCountry.size} region files, passport_rank.json, visa_unlocks.json, visa_changes.json, phenomena.json)`);
