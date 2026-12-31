import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daylightHours, formatHours } from '../src/components/country/daylight';

test('daylight hours follow the sunrise equation', () => {
  const near = (h: number, want: number) => assert.ok(Math.abs(h - want) < 0.25, `${h} is not about ${want}`);
  near(daylightHours(0, 3), 12.1); // the equator, all year
  near(daylightHours(51.5, 6), 16.6); // London in June
  near(daylightHours(51.5, 12), 7.8); // London in December
  near(daylightHours(-33.9, 12), 14.4); // Sydney in December
  assert.equal(daylightHours(78, 6), 24); // Svalbard: midnight sun
  assert.equal(daylightHours(78, 12), 0); // and polar night
  assert.equal(formatHours(14.999), '15h 00m');
});
