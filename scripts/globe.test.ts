import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geoArea } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Feature, Polygon } from 'geojson';
import world from 'world-atlas/countries-50m.json' with { type: 'json' };
import { daylightHours } from '../src/components/country/daylight';
import { sunLat } from '../src/components/map/theme';
import { angle, forGlobe, isDay, nightRing, rgba, subsolar } from '../src/components/globe/maths';

test("the globe's terminator follows the month's declination", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 0, 15, h));
  // The sun is over the longitude where it's noon: Greenwich at 12:00 UTC, 90°W at 18:00, the date line at midnight.
  assert.deepEqual([at(12), at(18), at(0), at(6)].map((d) => subsolar(0, d)[0]), [0, -90, -180, 90]);
  const june = subsolar(sunLat(6), at(12)), december = subsolar(sunLat(12), at(12));
  assert.ok(Math.abs(june[1] - 23.3) < 0.3 && Math.abs(december[1] + 23.3) < 0.3, `${june} ${december}`);
  assert.ok(isDay([0, 89], june) && !isDay([0, -89], june)); // June: midnight sun in the Arctic, polar night in the Antarctic
  assert.ok(!isDay([0, 89], december) && isDay([0, -89], december));
  // The drawn night polygon: its edge is 90° from the sun, it is dark on its pole's side and lit on the other, in every month.
  for (let m = 1; m <= 12; m++) {
    const sun = subsolar(sunLat(m), at(10)), ring = nightRing(sun), dark = ring.at(-1)![1];
    for (const [lon, lat] of ring.slice(0, 361).filter((_, i) => i % 15 === 0)) {
      assert.ok(Math.abs(angle([lon, lat], sun) - 90) < 0.01, `month ${m}: [${lon}, ${lat}] is not on the terminator`);
      const step = Math.sign(dark); // a degree towards the dark pole, then away from it
      if (Math.abs(lat) < 88) assert.ok(!isDay([lon, lat + step], sun) && isDay([lon, lat - step], sun), `month ${m}: wrong side at ${lon}°`);
    }
  }
  // The lit share of a latitude is the day length: the sunrise equation's, less its ~0.833° of refraction and solar disc.
  const lit = (lat: number, m: number) => Array.from({ length: 360 }, (_, lon) => isDay([lon - 180, lat], subsolar(sunLat(m), at(12)))).filter(Boolean).length / 15;
  for (const [lat, m] of [[51.5, 6], [51.5, 12], [-33.9, 12], [0, 3]]) {
    const h = lit(lat, m), want = daylightHours(lat, m);
    assert.ok(want - h > -0.1 && want - h < 0.5, `${lat}° in month ${m}: ${h} h lit, the sunrise equation says ${want} h`);
  }
});

test('the globe reads the colour forms colourOf and the theme return', () => {
  assert.deepEqual(rgba('#2166ac'), [33, 102, 172, 1]);
  assert.deepEqual(rgba('rgb(10, 20, 30)'), [10, 20, 30, 1]);
  assert.deepEqual(rgba('rgba(255, 255, 255, .28)'), [255, 255, 255, 0.28]);
});

test("the globe's shapes never turn inside out or jump across the antimeridian", () => {
  const atlas = world as unknown as Parameters<typeof feature>[0];
  const { features } = feature(atlas, (atlas.objects as Record<string, Parameters<typeof feature>[1]>).countries) as { features: Feature[] };
  for (const f of features) {
    const g = forGlobe(f).geometry;
    for (const coordinates of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) {
      assert.ok(geoArea({ type: 'Polygon', coordinates } as Polygon) < 2 * Math.PI, `${f.properties?.name} would cover the globe`);
      for (const r of coordinates) assert.ok(r.every((p, i) => !i || Math.abs(p[0] - r[i - 1][0]) < 180), `${f.properties?.name} jumps across 180°`);
    }
  }
});
