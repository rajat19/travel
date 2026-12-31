/** Asserts for the where-to-go finder (src/lib/finder.ts). Run: npm run check:finder */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { CountryData, MonthData } from '../src/types';
import { DEFAULT_FINDER, VISA_OK, type VisaOk, continentOf, findPicks, findTwins, fitsVisa, readFinder, together, whyLine, writeFinder } from '../src/lib/finder';
import { MONTHS, type VisaFile } from '../src/lib/data';
import { readVisaCsv, visaByPassport } from './data';

const json = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const registry: { iso2: string; iso3: string; name: string; centroid: [number, number] }[] = json('countries.json');

// Every registry country but Antarctica has exactly one continent.
for (const c of registry) if (c.iso2 !== 'AQ') assert.ok(continentOf(c.iso2), `${c.iso2} has no continent`);

// Matching and ranking on a toy world.
const month = (o: Partial<MonthData>): MonthData => ({ avgDayTemp: 25, avgNightTemp: 15, rainfall: 10, bestTime: 'best', wetDays: 2, humidity: 50, sunshine: 9, score: 80, ...o });
const country = (code: string, alpha3: string, may: Partial<MonthData>, jun = may): CountryData =>
  ({ name: code, code, coordinates: [0, 0], alternativeCodes: { alpha3 }, monthlyData: { May: month(may), June: month(jun) } });
const world = [
  country('PT', 'PRT', { score: 90 }), // fits best
  country('ES', 'ESP', { score: 70 }, { score: 95 }), // June beats May
  country('NO', 'NOR', { avgDayTemp: 12 }), // too cold
  country('TH', 'THA', { rainfall: 200, wetDays: 20 }), // too wet
  country('JP', 'JPN', { humidity: 85 }), // too humid when capped
  country('RU', 'RUS', {}), // visa required
  country('MA', 'MAR', { score: 60 }), // visa-free but only 14 days
];
const visa: VisaFile = { passport: 'IND', requirements: { PRT: 'free', ESP: 'evisa', NOR: 'free', THA: 'voa', JPN: 'evisa', RUS: 'sticker', MAR: 'free' }, days: { PRT: 90, MAR: 14 } };
const f = { ...DEFAULT_FINDER, rainMax: 100, humidityMax: 70, minDays: 30 };
const picks = findPicks(world, f, [5, 6], visa);
assert.deepEqual(picks.map((p) => [p.country.code, p.month]), [['ES', 6], ['PT', 5]]);
assert.equal(whyLine(picks[1], f, true), 'May: 25°C, dry, 50% humidity, visa-free 90 days');
assert.equal(whyLine(picks[0], { ...f, humidityMax: null }, false), '25°C, dry, eVisa');
// Without a passport there is no visa filter; the region filter still applies.
assert.equal(findPicks(world, { ...f, humidityMax: null }, [5]).length, 5);
assert.deepEqual(findPicks(world, { ...f, continent: 'as' }, [5]).map((p) => p.country.code), []);
assert.deepEqual(findPicks(world, { ...f, continent: 'af', humidityMax: null }, [5]).map((p) => p.country.code), ['MA']);
// Two passports (p2): the map's weaker-of-the-two entry plus the shorter visa-free stay; neither home counts as home.
const gbr: VisaFile = { passport: 'GBR', requirements: { PRT: 'free', ESP: 'free', NOR: 'free', THA: 'free', JPN: 'free', RUS: 'evisa', MAR: 'free', IND: 'evisa' }, days: { PRT: 30, NOR: 90 } };
const both = together(visa, gbr);
assert.deepEqual(both.requirements, { PRT: 'free', ESP: 'evisa', NOR: 'free', THA: 'voa', JPN: 'evisa', RUS: 'sticker', MAR: 'free', IND: 'evisa' });
assert.deepEqual(both.days, { PRT: 30, NOR: 90, MAR: 14 });
assert.equal(fitsVisa('IND', DEFAULT_FINDER, both), 'evisa');
assert.deepEqual(findPicks(world, { ...f, minDays: 60 }, [5, 6], visa).map((p) => p.country.code), ['ES', 'PT']);
assert.deepEqual(findPicks(world, { ...f, minDays: 60 }, [5, 6], both).map((p) => p.country.code), ['ES']); // Portugal: 30 days together
assert.equal(whyLine(findPicks(world, f, [5], both).find((p) => p.iso3 === 'PRT')!, f, false), '25°C, dry, 50% humidity, visa-free 30 days');
// "Visa required" is opt-in; no admission never passes; the stay minimum only binds visa-free; with p2 the weaker entry decides.
const all = { ...DEFAULT_FINDER, visa: VISA_OK };
assert.equal(fitsVisa('RUS', DEFAULT_FINDER, both), null);
assert.equal(fitsVisa('RUS', { ...all, minDays: 90 }, both), 'sticker'); // IND sticker + GBR eVisa
assert.equal(fitsVisa('PRK', all, { passport: 'IND', requirements: { PRK: 'none' }, days: {} }), null);

// URL state survives a round trip, and junk falls back to the defaults.
const q = (s: string) => new URLSearchParams(s);
const sample = { ...DEFAULT_FINDER, months: [3, 4], tempMin: -2, rainMax: 12, rainUnit: 'days' as const, visa: ['free' as const], minDays: 30, continent: 'eu' as const, twin: { country: 'PRT', from: 5, to: 12 } };
const params = new URLSearchParams(Object.entries(writeFinder(sample)).filter(([, v]) => v));
assert.deepEqual(readFinder(params), sample);
assert.equal(params.toString(), 'f=1&fm=3.4&flo=-2&fwet=12&fv=free&fd=30&freg=eu&fw=PRT&fwa=5&fwb=12');
assert.deepEqual(readFinder(q('f=1&fm=0.13.x&flo=hot&fhi=99&fv=bribe&freg=mars&fwet=any')), { ...DEFAULT_FINDER, tempMax: 40, rainUnit: 'days' });
assert.equal(readFinder(q('flo=10')), null);
assert.deepEqual(Object.values(writeFinder(null)).filter(Boolean), []);
assert.equal(writeFinder(DEFAULT_FINDER).fv, '');
assert.equal(writeFinder(all).fv, 'free.voa.evisa.sticker');
assert.deepEqual(readFinder(q('f=1&fv=free.voa.evisa.sticker'))!.visa, VISA_OK);
assert.deepEqual(readFinder(q('f=1&fv=free.voa'))!.visa, ['free', 'voa']); // links from before "Visa required" read the same

// Weather twins on the real data: an identical month is the nearest, and Portugal's May twins are close on every feature.
const climate: Record<string, Pick<CountryData, 'monthlyData'>> = json('climate.json');
const countries: CountryData[] = registry.filter((c) => climate[c.iso2])
  .map((c) => ({ name: c.name, code: c.iso2, coordinates: c.centroid, alternativeCodes: { alpha3: c.iso3 }, ...climate[c.iso2] }));
const clone = { ...countries.find((c) => c.code === 'PT')!, name: 'Clone', code: 'ZZ', alternativeCodes: { alpha3: 'ZZZ' } };
clone.monthlyData = { ...clone.monthlyData, December: clone.monthlyData.May };
assert.equal(findTwins([...countries, clone], 'PRT', 5, 12)[0].iso3, 'ZZZ');
const twins = findTwins(countries, 'PRT', 5, 12);
assert.equal(twins.length, 5);
assert.ok(twins.every((t) => t.iso3 !== 'PRT'));
const may = climate.PT.monthlyData.May;
for (const { country: c, d } of twins) {
  assert.ok(Math.abs(d.avgDayTemp - may.avgDayTemp) <= 6 && Math.abs(d.avgNightTemp - may.avgNightTemp) <= 6, `${c.name} temperature`);
  assert.ok(Math.abs(d.humidity - may.humidity) <= 12 && Math.abs(d.sunshine - may.sunshine) <= 2, `${c.name} humidity or sun`);
}
assert.deepEqual(findTwins(countries, 'XXX', 5, 12), []);

// Real visa data: an Indian passport needs a visa for the USA, so the USA shows only with "Visa required" ticked.
const ind = visaByPassport(readVisaCsv('data/visa_tidy_iso3.csv')).get('IND')!;
assert.equal(ind.requirements.USA, 'sticker');
const showsUsa = (visa: VisaOk[]) => findPicks(countries, { ...DEFAULT_FINDER, visa }, [5], ind).some((p) => p.iso3 === 'USA');
assert.ok(!showsUsa(DEFAULT_FINDER.visa), 'USA without Visa required');
assert.ok(showsUsa([...DEFAULT_FINDER.visa, 'sticker']), 'USA with Visa required');

console.log(`finder ok: Portugal in May feels like ${twins.map((t) => t.country.name).join(', ')} in December`);
console.log(`top picks in ${MONTHS[2]} (defaults, no passport): ${findPicks(countries, DEFAULT_FINDER, [3]).slice(0, 5).map((p) => `${p.country.name} ${p.d.score}`).join(', ')}`);
