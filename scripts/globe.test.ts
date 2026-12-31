import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geoArea, geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Feature, Polygon } from 'geojson';
import world from 'world-atlas/countries-50m.json' with { type: 'json' };
import { daylightHours } from '../src/components/country/daylight';
import { sunLat } from '../src/components/map/theme';
import { angle, css, facing, isDay, lerp, night, pieces, rgba, subsolar, unit } from '../src/components/globe/maths';

test("the globe's terminator follows the month's declination", () => {
  const june = subsolar(sunLat(6), 0), december = subsolar(sunLat(12), 0);
  assert.ok(Math.abs(june[1] - 23.3) < 0.3 && Math.abs(december[1] + 23.3) < 0.3, `${june} ${december}`);
  assert.ok(isDay([0, 89], june) && !isDay([0, -89], june)); // June: midnight sun in the Arctic, polar night in the Antarctic
  assert.ok(!isDay([0, 89], december) && isDay([0, -89], december));
  // The drawn night circle agrees with isDay, away from the terminator itself.
  for (const p of [june, [june[0] + 60, 0], [june[0] + 120, 0], [june[0] + 180, -june[1]], [june[0] - 100, -40]] as [number, number][]) {
    assert.equal(geoContains(night(june), p), !isDay(p, june), `${p}`);
  }
  // The lit share of a latitude is the day length: the sunrise equation's, less its ~0.833° of refraction and solar disc.
  const lit = (lat: number, m: number) => Array.from({ length: 360 }, (_, lon) => isDay([lon - 180, lat], subsolar(sunLat(m), 0))).filter(Boolean).length / 15;
  for (const [lat, m] of [[51.5, 6], [51.5, 12], [-33.9, 12], [0, 3]]) {
    const h = lit(lat, m), want = daylightHours(lat, m);
    assert.ok(want - h > -0.1 && want - h < 0.5, `${lat}° in month ${m}: ${h} h lit, the sunrise equation says ${want} h`);
  }
});

test('globe colours tween between the forms colourOf returns', () => {
  assert.deepEqual(rgba('#2166ac'), [33, 102, 172, 1]);
  assert.deepEqual(rgba('rgb(10,20,30)'), [10, 20, 30, 1]);
  assert.deepEqual(rgba('rgba(255,255,255,0.55)'), [255, 255, 255, 0.55]);
  assert.equal(css(lerp(rgba('#000000'), rgba('rgba(255,255,255,0.5)'), 0.5)), 'rgba(128,128,128,0.75)');
});

test('thinning the atlas never turns a shape inside out, and culling never hides a polygon you could see', () => {
  const atlas = world as unknown as Parameters<typeof feature>[0];
  const { features } = feature(atlas, (atlas.objects as Record<string, Parameters<typeof feature>[1]>).countries) as { features: Feature[] };
  const views: [number, number][] = [[45, 20], [-100, 40], [170, -15], [0, 90], [20, -60]];
  for (const f of features) {
    for (const q of pieces(f)) {
      assert.ok(geoArea({ type: 'Polygon', coordinates: q.coordinates } as Polygon) < 2 * Math.PI, `${f.properties?.name} would cover the globe`);
      for (const v of views) {
        const seen = q.coordinates[0].some((p) => angle(p as [number, number], v) < 90);
        assert.ok(!seen || facing(q, unit(v)), `${f.properties?.name} culled from over ${v}`);
      }
    }
  }
});
