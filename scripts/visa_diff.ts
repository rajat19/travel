// Markdown summary of visa changes between two passport-index tidy ISO3 CSVs, grouped by passport.
// Usage: node --import tsx scripts/visa_diff.ts old.csv new.csv > body.md
import { readFileSync } from 'node:fs';
import { readVisaCsv, visaByPassport } from './data';
import type { CountryEntry, VisaFile } from '../src/lib/data';
import type { VisaCategory } from '../src/lib/visa';

const [oldPath, newPath] = process.argv.slice(2);
const before = visaByPassport(readVisaCsv(oldPath));
const after = visaByPassport(readVisaCsv(newPath));
const registry: CountryEntry[] = JSON.parse(readFileSync('data/countries.json', 'utf8'));
const name = new Map(registry.map(c => [c.iso3, c.name]));

const LABEL: Record<VisaCategory, string> = {
  free: 'visa-free', voa: 'visa on arrival', evisa: 'eVisa/ETA', sticker: 'visa required',
  none: 'no admission', 'n/a': 'no data', other: 'other',
};
const show = (f: VisaFile | undefined, dest: string) => {
  const req = f?.requirements[dest];
  if (!req) return 'no data';
  return f.days[dest] ? `${LABEL[req]} (${f.days[dest]}d)` : LABEL[req];
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const sections: string[] = [];
let total = 0;
const byCode = (a: string, b: string) => a.localeCompare(b);
for (const p of [...new Set([...before.keys(), ...after.keys()])].sort(byCode)) {
  const b = before.get(p), a = after.get(p);
  const dests = [...new Set([...Object.keys(b?.requirements ?? {}), ...Object.keys(a?.requirements ?? {})])].sort(byCode);
  const lines = dests
    .filter(d => show(b, d) !== show(a, d))
    .map(d => `- ${d} ${name.get(d) ?? ''}: ${show(b, d)} → **${show(a, d)}**`);
  if (!lines.length) continue;
  total += lines.length;
  sections.push(`<details><summary><b>${p}</b> ${name.get(p) ?? ''}: ${plural(lines.length, 'change')}</summary>\n\n${lines.join('\n')}\n</details>`);
}

let body = `Weekly sync with [ilyankou/passport-index-dataset](https://github.com/ilyankou/passport-index-dataset).\n\n` +
  (total ? `**${plural(total, 'change')} across ${plural(sections.length, 'passport')}.**\n\n${sections.join('\n')}` : 'No requirement changes.');
const LIMIT = 60_000; // GitHub caps PR bodies at 65,536 characters
if (body.length > LIMIT) body = body.slice(0, body.lastIndexOf('\n<details>', LIMIT)) + '\n\n…truncated; see the CSV diff.';
console.log(body);
