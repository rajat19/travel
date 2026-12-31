import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_TRAVEL, formatPercent, markOf, parseTravel, travelStats, withMark } from '../src/lib/travel';

test('stored marks parse; anything else reads as no marks', () => {
  assert.deepEqual(parseTravel(JSON.stringify({ visited: ['JPN', 'JPN', 'FRA'], wishlist: ['FRA', 'PER'], extra: 1 })), { visited: ['JPN', 'FRA'], wishlist: ['PER'] });
  for (const raw of [null, '', '{', 'null', '[]', '"JPN"', '{"visited":["JPN"]}', '{"visited":"JPN","wishlist":[]}', '{"visited":["jpn"],"wishlist":[]}', '{"visited":[1],"wishlist":[]}']) {
    assert.deepEqual(parseTravel(raw), NO_TRAVEL, String(raw));
  }
});

test('a country is in one list at most', () => {
  let t = withMark(NO_TRAVEL, 'JPN', 'wishlist');
  assert.equal(markOf(t, 'JPN'), 'wishlist');
  t = withMark(t, 'JPN', 'visited');
  assert.deepEqual(t, { visited: ['JPN'], wishlist: [] });
  assert.deepEqual(withMark(t, 'JPN', null), NO_TRAVEL);
  assert.equal(markOf(t, undefined), undefined);
});

test('stats count registry countries, continents and the wishlist', () => {
  const registry = [['JP', 'JPN'], ['CN', 'CHN'], ['FR', 'FRA'], ['PE', 'PER'], ['AQ', 'ATA'], ['KE', 'KEN'], ['NZ', 'NZL'], ['US', 'USA']].map(([iso2, iso3]) => ({ iso2, iso3 }));
  const s = travelStats({ visited: ['JPN', 'CHN', 'FRA', 'ATA', 'XXX'], wishlist: ['PER', 'YYY'] }, registry);
  assert.deepEqual(s, { visited: 4, wishlist: 1, total: 8, percent: 50, continents: 3 }); // Asia, Europe, Antarctica; XXX and YYY are unknown
  assert.equal(travelStats(NO_TRAVEL, []).percent, 0);
  assert.equal(formatPercent((1 / 237) * 100), '0.4%');
  assert.equal(formatPercent(9.97), '10%');
  assert.equal(formatPercent(18.4), '18%');
  assert.equal(formatPercent(0), '0%');
});
