// Year-in-travel poster (#9): the My map as a standalone SVG, drawn to a canvas with the title, stats and date. No dependency.
import { geoEqualEarth, geoPath } from 'd3-geo';
import { CONTINENT_COUNT, Travel, TravelStats, formatPercent, markOf } from '@/lib/travel';
import type { Place } from '../map/theme';

/** Okabe–Ito blue and orange (colour-blind safe) on silver foil by day, graphite by night. Wishlist is also hatched, so it never relies on hue. */
export const MINE = {
  light: { foil: ['#cbc6bc', '#eeebe5', '#b8b2a7'], visited: '#0072b2', wish: '#e69f00', line: '#ffffff', sea: '#ffffff80', bg: ['#f8f5f0', '#e2dbce'], ink: '#1d2a44' },
  dark: { foil: ['#2c3347', '#4a5572', '#232a3a'], visited: '#56b4e9', wish: '#e69f00', line: '#04060d', sea: '#050a18', bg: ['#111a36', '#020409'], ink: '#e6ecf7' },
};
export type MineColours = typeof MINE.light;

/** The foil gradient and wishlist hatch, as markup: the live map and the poster share it. Both scale to each country's bounding box or the map's zoom. */
export const mineDefs = (c: MineColours) =>
  `<linearGradient id="mm-foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.foil[0]}"/><stop offset=".5" stop-color="${c.foil[1]}"/><stop offset="1" stop-color="${c.foil[2]}"/></linearGradient>`
  + `<pattern id="mm-wish" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="${c.foil[1]}"/><rect width="3.5" height="7" fill="${c.wish}"/></pattern>`;

export type PosterFormat = 'portrait' | 'landscape';
type Box = [[number, number], [number, number]];
const LAYOUT: Record<PosterFormat, { w: number; h: number; map: Box; x: number; eyebrow: number; title: [number, number]; key: number; stats: { x: number[]; y: number[]; big: number; small: number }; foot: number }> = {
  portrait: { w: 1080, h: 1350, map: [[48, 260], [1032, 820]], x: 72, eyebrow: 118, title: [204, 84], key: 880, stats: { x: [72, 560], y: [1010, 1170], big: 104, small: 28 }, foot: 1292 },
  landscape: { w: 1200, h: 630, map: [[430, 30], [1176, 600]], x: 56, eyebrow: 74, title: [134, 50], key: 196, stats: { x: [56, 236], y: [300, 430], big: 64, small: 18 }, foot: 584 },
};

export const drawPoster = async (format: PosterFormat, places: Place[], travel: Travel, s: TravelStats, dark: boolean, date = new Date()) => {
  const L = LAYOUT[format], c = MINE[dark ? 'dark' : 'light'];
  const path = geoPath(geoEqualEarth().fitExtent(L.map, { type: 'Sphere' }));
  const fill = (p: Place) => ((m) => (m === 'visited' ? c.visited : m === 'wishlist' ? 'url(#mm-wish)' : 'url(#mm-foil)'))(markOf(travel, p.iso3));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L.w}" height="${L.h}">`
    + `<defs>${mineDefs(c)}<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient></defs>`
    + `<rect width="100%" height="100%" fill="url(#bg)"/><path d="${path({ type: 'Sphere' })}" fill="${c.sea}"/>`
    + places.map((p) => `<path d="${path(p.feature) ?? ''}" fill="${fill(p)}" stroke="${c.line}" stroke-width=".5"/>`).join('')
    + '</svg>';
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const display = 'Fraunces, Georgia, serif', sans = 'Inter, system-ui, sans-serif';
  await img.decode();
  // Canvas text only uses fonts that have loaded; offline it falls back to Georgia and the system font.
  await Promise.all([`500 40px ${display}`, `300 40px ${display}`, `500 20px ${sans}`, `600 20px ${sans}`].map((f) => document.fonts.load(f).catch(() => [])));

  const canvas = Object.assign(document.createElement('canvas'), { width: L.w, height: L.h });
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const text = (t: string, x: number, y: number, font: string, alpha = 1) => {
    ctx.font = font; ctx.fillStyle = c.ink; ctx.globalAlpha = alpha; ctx.fillText(t, x, y); ctx.globalAlpha = 1;
    return ctx.measureText(t).width;
  };
  const small = L.stats.small;
  text('WANDERER · YEAR IN TRAVEL', L.x, L.eyebrow, `600 ${Math.round(small * 0.8)}px ${sans}`, 0.75);
  text(`My world in ${date.getFullYear()}`, L.x, L.title[0], `500 ${L.title[1]}px ${display}`);

  // Key: solid visited, hatched wishlist, foil for the rest.
  let kx = L.x;
  const sw = Math.round(small * 0.9);
  for (const [label, kind] of [['Been here', 'visited'], ['Want to go', 'wishlist'], ['Not yet', 'none']] as const) {
    const y = L.key - sw + 3;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(kx, y, sw, sw, 4); ctx.clip();
    const foil = ctx.createLinearGradient(kx, y, kx + sw, y + sw);
    c.foil.forEach((f, i) => foil.addColorStop(i / 2, f));
    ctx.fillStyle = kind === 'visited' ? c.visited : foil;
    ctx.fill();
    if (kind === 'wishlist') {
      ctx.strokeStyle = c.wish; ctx.lineWidth = sw / 5;
      for (let i = -sw; i < sw * 2; i += sw / 2.5) { ctx.moveTo(kx + i, y + sw); ctx.lineTo(kx + i + sw, y); }
      ctx.stroke();
    }
    ctx.restore();
    kx += sw + 8 + text(label, kx + sw + 8, L.key, `500 ${small}px ${sans}`, 0.85) + small * 1.2;
  }

  const stats = [
    [String(s.visited), s.visited === 1 ? 'country' : 'countries'],
    [formatPercent(s.percent), `of ${s.total} countries`],
    [`${s.continents}/${CONTINENT_COUNT}`, 'continents'],
    [String(s.wishlist), 'on the wishlist'],
  ];
  stats.forEach(([big, label], i) => {
    const x = L.stats.x[i % 2], y = L.stats.y[Math.floor(i / 2)];
    text(big, x, y, `300 ${L.stats.big}px ${display}`);
    text(label, x, y + small * 1.5, `500 ${small}px ${sans}`, 0.75);
  });
  text(`Made with Wanderer · ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, L.x, L.foot, `500 ${Math.round(small * 0.8)}px ${sans}`, 0.6);
  return canvas;
};

export const downloadPoster = async (format: PosterFormat, places: Place[], travel: Travel, s: TravelStats, dark: boolean) => {
  const date = new Date();
  const canvas = await drawPoster(format, places, travel, s, dark, date);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('the browser could not encode the PNG');
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `wanderer-travels-${date.toLocaleDateString('en-CA')}-${format}.png`, // en-CA dates are YYYY-MM-DD
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
