import { geoCircle } from 'd3-geo';
import type { Feature, Position } from 'geojson';

type LonLat = [number, number];

/**
 * Where the sun is overhead: the month's declination (sunLat), 45° west of the view centre. The camera stays put
 * relative to the sun, as it would in space, so the centre always sits in mid-afternoon and dusk crosses the visible face.
 */
export const subsolar = (dec: number, centreLon: number): LonLat => [centreLon - 45, dec];

/** The night hemisphere: everything more than 90° (plus `deeper`) from the sun, centred on the antisolar point. */
export const night = ([lon, lat]: LonLat, deeper = 0) => geoCircle().center([lon + 180, -lat]).radius(90 - deeper)();

const RAD = Math.PI / 180;
/** Great-circle angle in degrees (d3's geoDistance would add to the main chunk: d3-geo is one module). */
export const angle = ([l1, p1]: LonLat, [l2, p2]: LonLat) =>
  Math.acos(Math.max(-1, Math.min(1, Math.sin(p1 * RAD) * Math.sin(p2 * RAD) + Math.cos(p1 * RAD) * Math.cos(p2 * RAD) * Math.cos((l1 - l2) * RAD)))) / RAD;
export const isDay = (p: LonLat, sun: LonLat) => angle(p, sun) < 90;

/** '#rrggbb', 'rgb(…)' or 'rgba(…)' → [r, g, b, a], the forms colourOf() returns. */
export const rgba = (c: string): number[] => (c.startsWith('#')
  ? [...[1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16)), 1]
  : [...(c.match(/[\d.]+/g) ?? []).map(Number), 1].slice(0, 4));
export const lerp = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t);
export const css = ([r, g, b, a]: number[]) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

// ponytail: every 6th vertex of the 50m atlas's long rings (95k → 35k vertices), since projecting them all costs ~20 ms
// a frame. A pixel on a phone's globe is ~34 km, so the loss is invisible until zoomed in. Short rings stay whole: thinning
// an atoll can reverse its winding, which on a sphere fills everything else. Visvalingam (topojson-simplify) if this falls short.
const thin = (ring: Position[]) => (ring.length < 100 ? ring : ring.filter((_, i) => i % 6 === 0 || i === ring.length - 1));

export const unit = ([lon, lat]: Position) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** One polygon of a country, thinned, with the cap around it: centre `c` (a unit vector) and the sine of its radius. */
export interface Piece { coordinates: Position[][]; c: number[]; sinR: number; speck: boolean }
export const pieces = (f: Feature): Piece[] => {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  const out = polys.map((p) => {
    const coordinates = p.map(thin), v = coordinates[0].map(unit);
    const sum = v.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]), n = Math.hypot(...sum) || 1;
    const c = sum.map((x) => x / n), cosR = Math.min(...v.map((u) => dot(u, c)));
    const sinR = cosR > 0 ? Math.sqrt(1 - cosR * cosR) : 2; // caps wider than a hemisphere always face you
    return { coordinates, c, sinR, speck: sinR < 0.005 }; // under ~0.6° across: a pixel or two unless zoomed in
  });
  const main = out.reduce((a, b) => (b.sinR > a.sinR ? b : a), out[0]);
  if (main) main.speck = false; // every country keeps its largest shape, so none vanishes
  return out;
};
/** False only when the whole polygon is behind the horizon for a viewer over `view` (a unit vector), with a little to spare. */
export const facing = (q: Piece, view: number[]) => dot(q.c, view) > -q.sinR - 0.01;
