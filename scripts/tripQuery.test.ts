/** Query → filters table for the rule-based trip search (src/lib/tripQuery.ts). Runs in npm test. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CountryEntry } from '../src/lib/data';
import { DEFAULT_FINDER, VISA_OK, type Finder } from '../src/lib/finder';
import { parseTripQuery } from '../src/lib/tripQuery';

// The built registry marks passports with visa data; rebuild that flag from the visa table, as scripts/build_data.ts does.
const read = (f: string) => readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8');
const passports = new Set(read('visa_tidy_iso3.csv').split('\n').slice(1).map((l) => l.split(',')[0]));
const registry: CountryEntry[] = JSON.parse(read('countries.json')).map((c: CountryEntry) => ({ ...c, passport: passports.has(c.iso3) || undefined }));
const NOW = new Date(2026, 11, 31); // December, so "next month" wraps to January

type Want = Partial<Finder> & { passport?: string; ignored?: string[] };
const CASES: [string, Want][] = [
  ['warm beach in Feb, visa-free for Indians, under 8h flight',
    { months: [2], tempMin: 22, tempMax: 32, visa: ['free'], passport: 'IND', ignored: ['beach', 'under 8h flight'] }],
  ['somewhere hot in July', { months: [7], tempMin: 28, tempMax: 40 }],
  ['mild and dry in spring', { months: [3, 4, 5], tempMin: 15, tempMax: 24, rainMax: 50 }],
  ['Europe in summer, not too hot', { months: [6, 7, 8], tempMin: 15, tempMax: 28, continent: 'eu' }],
  ['warm but not too hot', { tempMin: 22, tempMax: 28 }],
  ['visa on arrival for US citizens, 2 weeks in Asia', { visa: ['free', 'voa'], passport: 'USA', minDays: 14, continent: 'as' }],
  ['beaches in Southeast Asia in December with an Indian passport', { months: [12], continent: 'as', passport: 'IND', ignored: ['beaches'] }],
  ['20-28°C in March or April', { months: [3, 4], tempMin: 20, tempMax: 28 }],
  ['70 to 85°F, dry', { tempMin: 21, tempMax: 29, rainMax: 50 }],
  ['next month somewhere cool', { months: [1], tempMin: 8, tempMax: 18 }],
  ['above 25 degrees in Nov, eVisa ok, British passport', { months: [11], tempMin: 25, tempMax: 40, visa: ['free', 'evisa'], passport: 'GBR' }],
  ['around 25°C in autumn, from Brazil', { months: [9, 10, 11], tempMin: 22, tempMax: 28, passport: 'BRA' }],
  ['Mar-May, under 60 mm rain, South America', { months: [3, 4, 5], rainMax: 60, continent: 'sa' }],
  ['fewer than 5 rainy days in October', { months: [10], rainMax: 5, rainUnit: 'days' }],
  ['Nov to Feb, warm, for a month, visa-free for Germans', { months: [1, 2, 11, 12], tempMin: 22, tempMax: 32, minDays: 30, visa: ['free'], passport: 'DEU' }],
  ['not humid, Caribbean, visa free for Canadians for 10 days', { humidityMax: 60, continent: 'na', visa: ['free'], passport: 'CAN', minDays: 10 }],
  ['cool weather for 3 weeks in Scandinavia, Swiss passport', { tempMin: 8, tempMax: 18, minDays: 21, continent: 'eu', passport: 'CHE' }],
  ['winter sun', { months: [1, 2, 12], rainMax: 50 }],
  ['I may go to Japan in May', { months: [5], ignored: ['Japan'] }],
  ['skiing in the Alps in January', { months: [1], ignored: ['skiing in the Alps'] }],
  // Singular demonyms aren't people, a second passport is reported, and so are passports without visa data.
  ['Chinese food in Italy', { ignored: ['Chinese food in Italy'] }],
  ['for Dutch citizens and Belgians', { passport: 'NLD', ignored: ['Belgians'] }],
  ['from Greenland, South Africa in June', { months: [6], ignored: ['Greenland', 'South Africa'] }],
  // Accepting a visa you must apply for means accepting every easier entry; "no visa required" still means visa-free only.
  ['warm in May, any visa, Indian passport', { months: [5], tempMin: 22, tempMax: 32, visa: VISA_OK, passport: 'IND' }],
  ["need a visa is fine, don't mind visas, happy to get a visa for Europe in June", { months: [6], continent: 'eu', visa: VISA_OK }],
  ["no visa required, don't need a visa, for Brits", { visa: ['free'], passport: 'GBR' }],
  ['', {}],
];

for (const [q, { passport, ignored = [], ...finder }] of CASES) {
  test(`"${q}"`, () => {
    const r = parseTripQuery(q, registry, NOW);
    assert.deepEqual(r.finder, { ...DEFAULT_FINDER, ...finder });
    assert.equal(r.passport, passport);
    assert.deepEqual(r.ignored, ignored);
  });
}

test('understood chips for the issue example', () => {
  const r = parseTripQuery('warm beach in Feb, visa-free for Indians, under 8h flight', registry, NOW);
  assert.deepEqual(r.understood, ['Feb', '22–32°C', 'India passport', 'Visa-free']);
  assert.deepEqual(parseTripQuery('rainy season, visa on arrival', registry, NOW).understood, ['Any rain', 'Visa-free or visa on arrival']);
  assert.deepEqual(parseTripQuery('any visa', registry, NOW).understood, ['Any visa, including visa required']);
});
