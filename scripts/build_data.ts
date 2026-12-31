// Validate data/ and write compact static assets to public/data/v1/. `--check` only validates.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadData, PassportRank, visaByPassport } from './data';
import { mobilityScore, rankPassports } from '../src/lib/passport';

const { registry, climate, visa, unlocks, changes } = loadData();
const passports = visaByPassport(visa);
console.log(`data/ is valid: ${registry.length} countries, ${Object.keys(climate).length} with climate, ${passports.size} passports`);
if (process.argv.includes('--check')) process.exit(0);

const out = 'public/data/v1';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/visa`, { recursive: true });
const write = (path: string, data: unknown) => writeFileSync(`${out}/${path}`, JSON.stringify(data));

write('countries.json', registry.map(c => (passports.has(c.iso3) ? { ...c, passport: true } : c)));
write('climate.json', climate);
for (const [iso3, file] of passports) write(`visa/${iso3}.json`, file);
// Ranking needs every passport, and the app loads only one visa file, so it ships as its own small file.
write('passport_rank.json', PassportRank.parse(rankPassports(Object.fromEntries(
  [...passports].map(([iso3, f]) => [iso3, mobilityScore(f.requirements)])))));
write('visa_unlocks.json', unlocks);
write('visa_changes.json', changes); // ponytail: whole history; ship only recent runs if it ever gets big
console.log(`Wrote ${out}/ (countries.json, climate.json, ${passports.size} visa files, passport_rank.json, visa_unlocks.json, visa_changes.json)`);
