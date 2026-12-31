import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchPassports, parseRecent, regionsOf, suggestPassports, withRecent } from '../src/lib/passportSearch';

const LIST = [ // sorted by name, as the app's list is
  { iso3: 'AND', iso2: 'AD', name: 'Andorra' },
  { iso3: 'AUT', iso2: 'AT', name: 'Austria', aliases: ['Österreich'] },
  { iso3: 'BIH', iso2: 'BA', name: 'Bosnia and Herzegovina' },
  { iso3: 'DNK', iso2: 'DK', name: 'Denmark' },
  { iso3: 'DEU', iso2: 'DE', name: 'Germany' },
  { iso3: 'IND', iso2: 'IN', name: 'India' },
  { iso3: 'IDN', iso2: 'ID', name: 'Indonesia' },
  { iso3: 'CIV', iso2: 'CI', name: 'Ivory Coast', aliases: ["Côte d'Ivoire"] },
  { iso3: 'PAK', iso2: 'PK', name: 'Pakistan' },
  { iso3: 'UKR', iso2: 'UA', name: 'Ukraine' },
  { iso3: 'GBR', iso2: 'GB', name: 'United Kingdom', aliases: ['UK'] },
  { iso3: 'USA', iso2: 'US', name: 'United States' },
];
const names = (q: string) => matchPassports(q, LIST).map((p) => p.name);

test('name start, then word start, then substring', () => {
  assert.deepEqual(names('ind'), ['India', 'Indonesia']); // IND is India's code too: tier 0
  assert.deepEqual(names('her'), ['Bosnia and Herzegovina']); // word start
  assert.deepEqual(names('stat'), ['United States']);
  assert.deepEqual(names('an'), ['Andorra', 'Bosnia and Herzegovina', 'Germany', 'Pakistan']);
  assert.deepEqual(names('ki'), ['United Kingdom', 'Pakistan']); // a word start beats an alphabetically earlier substring
  assert.deepEqual(names('united'), ['United Kingdom', 'United States']);
  assert.deepEqual(names('zz'), []);
  assert.deepEqual(names('  '), []);
});

test('ISO codes, aliases, case and accents', () => {
  assert.deepEqual(names('de'), ['Germany', 'Denmark']); // DE exact code first
  assert.deepEqual(names('US'), ['United States', 'Austria']); // the code, then a substring
  assert.deepEqual(names('gbr'), ['United Kingdom']);
  assert.deepEqual(names('uk'), ['Ukraine', 'United Kingdom']); // the alias "UK" ranks after every name match
  assert.deepEqual(names('os'), ['Bosnia and Herzegovina', 'Austria']); // even a name substring beats an alias start (Österreich)
  assert.deepEqual(names('osterreich'), ['Austria']);
  assert.deepEqual(names('CÔTE'), ['Ivory Coast']);
  assert.deepEqual(names("cote d'iv"), ['Ivory Coast']);
});

test('empty-query suggestions: current, recent, the language region, then filler', () => {
  const iso = (current: string, recent: string[], regions: string[]) => suggestPassports(LIST, current, recent, regions).map((p) => p.iso3);
  assert.deepEqual(iso('IND', ['DEU', 'IND'], ['US']), ['IND', 'DEU', 'USA', 'AND']);
  assert.deepEqual(iso('', [], ['XX', 'GB']), ['GBR', 'AND', 'AUT', 'BIH']);
  assert.deepEqual(iso('', ['UKR', 'USA', 'IND', 'DEU'], []), ['UKR', 'USA', 'IND', 'DEU']);
  assert.deepEqual(regionsOf(['en-IN', 'en', 'zh-Hant-TW', 'not a tag!']), ['IN', 'TW']);
});

test('recent passports survive a corrupt store', () => {
  assert.deepEqual(withRecent(['DEU', 'IND', 'USA'], 'IND'), ['IND', 'DEU', 'USA']);
  assert.deepEqual(withRecent(['DEU', 'IND', 'USA'], 'GBR'), ['GBR', 'DEU', 'IND']);
  assert.deepEqual(parseRecent('["IND","DEU"]'), ['IND', 'DEU']);
  assert.deepEqual(parseRecent('[1,"ind","IND"]'), ['IND']);
  for (const raw of [null, '', '{', 'null', '{"a":1}', '"IND"']) assert.deepEqual(parseRecent(raw), [], String(raw));
});
