// Runs after `vite build`. It writes:
// - dist/country/<iso3>/index.html: one page per registry country, with its own title, description, canonical
//   URL, OG/Twitter tags and static content. GitHub Pages serves deep links without a 404, and crawlers and
//   link previews see the country rather than the bare app shell. The app replaces the static content when it loads.
// - dist/og/<iso3>.png: a 1200×630 share card that uses the page's own RadialYear ring.
// - dist/404.html: the app shell, so other forms (/country/JP, /country/japan) still boot and redirect.
// - dist/sitemap.xml.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Resvg } from '@resvg/resvg-js';
import type { ClimateFile, CountryEntry } from '../src/lib/data';
import type { CountryData } from '../src/types';
import { BEST_LABEL, MONTHS, MONTH_PALETTE, PALETTES, bestMonths } from '../src/components/map/theme';
import { RadialYear } from '../src/components/country/RadialYear';

const started = Date.now();
const dist = 'dist';
const site: string = JSON.parse(readFileSync('package.json', 'utf8')).homepage; // https://rajat19.github.io/travel/
const base = new URL(site).pathname;
const shell = readFileSync(`${dist}/index.html`, 'utf8');
const registry: CountryEntry[] = JSON.parse(readFileSync(`${dist}/data/v1/countries.json`, 'utf8'));
const climate: ClimateFile = JSON.parse(readFileSync(`${dist}/data/v1/climate.json`, 'utf8'));
const FONT = 'scripts/fonts/Fraunces-500.ttf'; // SIL Open Font License; the licence is in the font's metadata

const esc = (s: string | number) => String(s).replace(/[&<>"]/g, (ch) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[ch]};`);
const META = ['description', 'og:title', 'og:description', 'og:url', 'og:image', 'twitter:image'] as const;
if (!shell.includes('<div id="root"></div>') || META.some((k) => !shell.includes(`="${k}" content="`))) {
  throw new Error('dist/index.html no longer has the root div or the meta tags that build_pages.ts fills in');
}

const summary = (c: CountryEntry, data?: CountryData) => {
  const rows = MONTHS.map((k, i) => ({ k, i, d: data?.monthlyData[k] })).filter((r) => r.d);
  if (!rows.length) return { label: '', best: '', peak: 0, description: `${c.name}: daylight by month and visa rules for your passport.` };
  const hot = rows.reduce((a, b) => (b.d.avgDayTemp > a.d.avgDayTemp ? b : a));
  const cold = rows.reduce((a, b) => (b.d.avgDayTemp < a.d.avgDayTemp ? b : a));
  const peak = rows.reduce((a, b) => ((b.d.score ?? 0) > (a.d.score ?? 0) ? b : a)); // also sets the card's palette
  const best = bestMonths(data);
  const none = best === 'None'; // no month rates best: name the comfiest instead
  return {
    label: none ? 'Comfiest month' : 'Best time to visit',
    best: none ? peak.k : best,
    peak: peak.i,
    description: `${none ? `No month in ${c.name} rates best; ${peak.k} comes closest.` : `Best time to visit ${c.name}: ${best}.`} `
      + `Days from ${cold.d.avgDayTemp}°C in ${cold.k} to ${hot.d.avgDayTemp}°C in ${hot.k}. `
      + `Weather, daylight${c.regions ? ', regions' : ''} and visa rules for your passport, month by month.`,
  };
};

const page = (c: CountryEntry, data: CountryData | undefined, description: string) => {
  const slug = c.iso3.toLowerCase();
  const title = `${c.name}: best time to visit, weather by month and visa · Wanderer`;
  const meta: Record<(typeof META)[number], string> = {
    description, 'og:title': title, 'og:description': description,
    'og:url': `${site}country/${slug}/`, 'og:image': `${site}og/${slug}.png`, 'twitter:image': `${site}og/${slug}.png`,
  };
  const rows = MONTHS.map((k) => [k, data?.monthlyData[k]] as const).filter(([, d]) => d);
  const table = rows.length ? `<table><caption>${esc(c.name)} by month, 1991–2020 averages</caption>`
    + '<thead><tr><th>Month</th><th>Day</th><th>Night</th><th>Rain</th><th>Rating</th></tr></thead><tbody>'
    + rows.map(([k, d]) => `<tr><th>${k}</th><td>${d.avgDayTemp} °C</td><td>${d.avgNightTemp} °C</td><td>${d.rainfall} mm</td><td>${BEST_LABEL[d.bestTime]}</td></tr>`).join('')
    + '</tbody></table>' : '';
  const body = `<main class="prerender"><h1>${esc(c.name)}</h1><p>${esc(description)}</p>${table}`
    + `<p><a href="${base}?c=${c.iso3}">Open ${esc(c.name)} on the Wanderer map</a></p></main>`;
  return shell
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*"/g, (tag, start, key) => (key in meta ? `${start}${esc(meta[key])}"` : tag))
    .replace('</head>', `  <link rel="canonical" href="${meta['og:url']}" />\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`);
};

/** "Saint Vincent and the Grenadines" → two lines, split at the space nearest the middle. */
const lines = (name: string) => {
  if (name.length <= 14) return [name];
  const spaces = [...name.matchAll(/ /g)].map((m) => m.index);
  if (!spaces.length) return [name];
  const cut = spaces.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a), spaces[0]);
  return [name.slice(0, cut), name.slice(cut + 1)];
};

const card = (c: CountryEntry, data: CountryData | undefined, { label, best, peak }: ReturnType<typeof summary>) => {
  const [bg, , accent, ink] = MONTH_PALETTE[peak]; // a flat background: a gradient makes the PNG 60% bigger
  const ring = renderToStaticMarkup(React.createElement(RadialYear, { c: data, pal: PALETTES.light }))
    .replace('<svg ', '<svg x="610" y="25" width="580" height="580" ');
  const name = lines(c.name);
  const size = Math.min(104, Math.floor(950 / Math.max(...name.map((l) => l.length))));
  const bestSize = Math.min(44, Math.floor(1000 / Math.max(1, best.length)));
  const top = 250 - (name.length - 1) * size * 0.5;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<style>text{font-family:Fraunces;fill:${ink}}.ry-best{fill:${accent};opacity:.14}.ry-grid{fill:none;stroke:${ink};stroke-opacity:.14}.ry-zero{stroke-opacity:.4}.ry-rain{fill:#4393c3;opacity:.55}.ry-val{font-size:12px}.ry-val,.ry-tick{paint-order:stroke;stroke:${bg};stroke-width:3px;stroke-linejoin:round}.ry-month{font-size:15px}.ry-tick{font-size:11px;opacity:.6}</style>
<rect width="1200" height="630" fill="${bg}"/>
<text x="72" y="104" font-size="24" letter-spacing="6" fill="${accent}">WANDERER</text>
${name.map((l, i) => `<text x="68" y="${top + i * size * 1.02}" font-size="${size}">${esc(l)}</text>`).join('')}
${best ? `<text x="72" y="${top + (name.length - 1) * size + 100}" font-size="28" opacity=".75">${label}</text>
<text x="72" y="${top + (name.length - 1) * size + 152}" font-size="${bestSize}" fill="${accent}">${esc(best)}</text>` : ''}
<text x="72" y="566" font-size="24" opacity=".7">Weather by month · daylight · visa rules</text>
${ring}
</svg>`;
  return new Resvg(svg, { font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Fraunces' } }).render().asPng();
};

mkdirSync(`${dist}/og`, { recursive: true });
for (const c of registry) {
  const slug = c.iso3.toLowerCase();
  const data = climate[c.iso2] && ({ name: c.name, code: c.iso2, coordinates: c.centroid, ...climate[c.iso2] } as CountryData);
  const s = summary(c, data);
  mkdirSync(`${dist}/country/${slug}`, { recursive: true });
  writeFileSync(`${dist}/country/${slug}/index.html`, page(c, data, s.description));
  writeFileSync(`${dist}/og/${slug}.png`, card(c, data, s));
}
copyFileSync(`${dist}/index.html`, `${dist}/404.html`);
const urls = [site, ...registry.map((c) => `${site}country/${c.iso3.toLowerCase()}/`)];
writeFileSync(`${dist}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`Wrote ${registry.length} country pages and share cards, 404.html and sitemap.xml in ${((Date.now() - started) / 1000).toFixed(1)}s`);
