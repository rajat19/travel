// Self-check for the passport power logic: npm test
import assert from 'node:assert/strict';
import { intersect, mobilityScore, rankPassports, unlocksFor, type VisaUnlock } from '../src/lib/passport';

// Score: visa-free 1, visa on arrival 1, eVisa 0.5, visa required / no admission 0.
assert.equal(mobilityScore({ A: 'free', B: 'voa', C: 'evisa', D: 'sticker', E: 'none' }), 2.5);
assert.equal(mobilityScore({}), 0);

// Rank: ties share a rank, and the next rank skips past them.
assert.deepEqual(rankPassports({ X: 3, Y: 5, Z: 5, W: 1 }), {
  Y: { score: 5, rank: 1 }, Z: { score: 5, rank: 1 }, X: { score: 3, rank: 3 }, W: { score: 1, rank: 4 },
});

// Intersection: the weaker of the two; each passport's own country counts as visa-free for it.
const ind = { passport: 'IND', requirements: { THA: 'free', JPN: 'evisa', USA: 'sticker', MDV: 'voa', NPL: 'free' } as const };
const usa = { passport: 'USA', requirements: { THA: 'free', JPN: 'free', IND: 'evisa', MDV: 'free', NPL: 'voa' } as const };
assert.deepEqual(intersect(ind, usa), { THA: 'free', JPN: 'evisa', USA: 'sticker', MDV: 'voa', NPL: 'voa', IND: 'evisa' });
assert.deepEqual(intersect(ind, usa), intersect(usa, ind)); // order doesn't matter
assert.deepEqual(intersect(ind, { passport: 'GBR', requirements: { THA: 'free' } }), { THA: 'free' }); // no data for one = left out

// Unlocks only list places this passport would otherwise need a visa or eVisa for.
const u = (destination: string, passports?: string[]): VisaUnlock => ({
  destination, passports, issuers: ['US'], documents: ['visa'], grants: 'free', conditions: '-', source: 'https://x', lastVerified: '2026-01-01',
});
assert.deepEqual(unlocksFor('IND', ind.requirements, [u('JPN'), u('USA'), u('THA'), u('IND')]).map((x) => x.destination), ['JPN', 'USA']);
assert.deepEqual(unlocksFor('IND', ind.requirements, [u('JPN', ['CHN']), u('USA', ['IND'])]).map((x) => x.destination), ['USA']);

console.log('passport checks passed');
