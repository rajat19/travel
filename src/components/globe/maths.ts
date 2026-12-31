import type { Feature, Position } from 'geojson';

type LonLat = [number, number];
const RAD = Math.PI / 180;

/**
 * Where the sun is overhead: at the month's declination (sunLat), over the longitude where it's noon at `at` (UTC), so the night
 * side is fixed to the Earth and turns with the globe. ponytail: ignores the equation of time (sundials run up to 16 min, 4°,
 * off the clock); add it if the terminator ever needs to be exact.
 */
export const subsolar = (dec: number, at: Date): LonLat => {
  const h = at.getUTCHours() + at.getUTCMinutes() / 60 + at.getUTCSeconds() / 3600;
  return [((((180 - 15 * h) % 360) + 540) % 360) - 180, dec];
};

/** Great-circle angle in degrees. */
export const angle = ([l1, p1]: LonLat, [l2, p2]: LonLat) =>
  Math.acos(Math.max(-1, Math.min(1, Math.sin(p1 * RAD) * Math.sin(p2 * RAD) + Math.cos(p1 * RAD) * Math.cos(p2 * RAD) * Math.cos((l1 - l2) * RAD)))) / RAD;
export const isDay = (p: LonLat, sun: LonLat) => angle(p, sun) < 90;

/**
 * The night side as a lon/lat polygon, the form deck.gl tessellates. The terminator is where the sun's elevation,
 * sin φ sin δ + cos φ cos δ cos H, is 0, so φ = atan(−cos H / tan δ): one latitude per degree of longitude, then round the dark pole.
 */
export const nightRing = ([sunLon, dec]: LonLat): LonLat[] => {
  const t = Math.tan(dec * RAD) || 1e-9, pole = dec > 0 ? -90 : 90;
  const edge = Array.from({ length: 361 }, (_, i): LonLat => [i - 180, Math.atan(-Math.cos((i - 180 - sunLon) * RAD) / t) / RAD]);
  return [...edge, [180, pole], [-180, pole]];
};

/** '#rrggbb', 'rgb(…)' or 'rgba(…)' → [r, g, b, a], the forms colourOf() and the theme's CSS colours take. */
export const rgba = (c: string): number[] => (c.startsWith('#')
  ? [...[1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16)), 1]
  : [...(c.match(/[\d.]+/g) ?? []).map(Number), 1].slice(0, 4));

// ponytail: every 6th vertex of the 50m atlas's long rings (95k → 35k vertices), so the globe tessellates and draws a third of
// the points. A pixel on a phone's globe is ~34 km, so the loss shows only when zoomed in. Short rings stay whole: thinning an
// atoll can reverse its winding. Visvalingam (topojson-simplify) if this falls short.
const thin = (ring: Position[]) => (ring.length < 100 ? ring : ring.filter((_, i) => i % 6 === 0 || i === ring.length - 1));
// Russia, Wrangel Island and a Fiji island jump from 180° to −180°. deck.gl tessellates in lon/lat, so it would stretch them round
// the world; on a globe 190° is −170°, so each point moves by whole turns to sit next to the one before.
const unwrap = (ring: Position[]) => ring.reduce<Position[]>((out, [lon, lat]) => {
  const prev = out.length ? out[out.length - 1][0] : lon;
  out.push([lon + 360 * Math.round((prev - lon) / 360), lat]);
  return out;
}, []);
const ring = (r: Position[]) => unwrap(thin(r));
/** A country's shape as the globe draws it: thinned, and continuous across the antimeridian. */
export const forGlobe = (f: Feature): Feature => {
  const g = f.geometry;
  if (g.type === 'Polygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.map(ring) } };
  if (g.type === 'MultiPolygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.map((p) => p.map(ring)) } };
  return f;
};
