// Validate data/ and write compact static assets to public/data/v1/. `--check` only validates.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadData, visaByPassport } from './data';

const { registry, climate, visa } = loadData();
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
console.log(`Wrote ${out}/ (countries.json, climate.json, ${passports.size} visa files)`);
