// Seasons design system: layers, colour scales (light + dark) and month palettes.
import type { Feature } from 'geojson';
import type { CountryData, MonthData } from '@/types';
import { MONTHS } from '@/lib/data';
import type { Mark } from '@/lib/travel';

export { MONTHS };
export type Layer = 'temp' | 'rain' | 'best' | 'visa' | 'mine';
export const LAYERS: Record<Layer, string> = { temp: 'Temperature', rain: 'Rainfall', best: 'Best time', visa: 'Visa', mine: 'My map' };
export type Best = MonthData['bestTime'];
export type VisaKind = 'home' | 'free' | 'voa' | 'evisa' | 'sticker' | 'none';
export type Value = number | Best | VisaKind | Mark | undefined;

/** A map feature joined to the countries registry and its climate. */
export interface Place {
  key: string; // iso3, or the atlas name when the registry has no match
  iso2?: string;
  iso3?: string;
  name: string;
  climate?: CountryData;
  feature: Feature;
}

export const BEST_ORDER: Best[] = ['best', 'okay', 'avoid'];
export const BEST_LABEL: Record<Best, string> = { best: 'Best time', okay: 'Okay', avoid: 'Avoid' };
export const VISA_ORDER: VisaKind[] = ['home', 'free', 'voa', 'evisa', 'sticker', 'none'];
export const VISA_LABEL: Record<VisaKind, string> = {
  home: 'Your passport', free: 'Visa-free', voa: 'Visa on arrival', evisa: 'eVisa / ETA', sticker: 'Visa required', none: 'No admission',
};

/** Linear RGB interpolation through hex stops, t in [0, 1]. */
const ramp = (stops: string[]) => {
  const rgb = stops.map((h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)));
  return (t: number) => {
    const x = Math.max(0, Math.min(1, t)) * (rgb.length - 1);
    const i = Math.min(Math.floor(x), rgb.length - 2), f = x - i;
    return `rgb(${rgb[i].map((c, j) => Math.round(c + (rgb[i + 1][j] - c) * f)).join(',')})`;
  };
};
const plasma = ramp(['#0d0887', '#46039f', '#7201a8', '#9c179e', '#bd3786', '#d8576b', '#ed7953', '#fb9f3a', '#fdca26', '#f0f921']);

// Continuous layers: temperature is linear over -10..40 °C, rainfall is sqrt over 0..300 mm.
export const toT = { temp: (v: number) => (v + 10) / 50, rain: (v: number) => Math.sqrt(Math.max(0, v) / 300) };
export const fromT = { temp: (t: number) => t * 50 - 10, rain: (t: number) => t * t * 300 };
export const TICKS = { temp: [-10, 0, 10, 20, 30, 40], rain: [0, 25, 50, 100, 200, 300] };

export interface Palette {
  temp: (t: number) => string;
  rain: (t: number) => string;
  best: Record<Best, string>;
  visa: Record<VisaKind, string>;
  none: string;
}

export const PALETTES: Record<'light' | 'dark', Palette> = {
  // ColorBrewer RdYlBu and YlGnBu are both rated colour-blind safe; best/visa use blue vs orange, never red vs green.
  light: {
    temp: ramp(['#313695', '#4575b4', '#74add1', '#abd9e9', '#e0f3f8', '#ffffbf', '#fee090', '#fdae61', '#f46d43', '#d73027', '#a50026']),
    rain: ramp(['#ffffd9', '#edf8b1', '#c7e9b4', '#7fcdbb', '#41b6c4', '#1d91c0', '#225ea8', '#253494', '#081d58']),
    best: { best: '#2166ac', okay: '#92c5de', avoid: '#f4a582' },
    visa: { home: '#6a3d9a', free: '#2166ac', voa: '#4393c3', evisa: '#92c5de', sticker: '#f4a582', none: '#b2182b' },
    none: 'rgba(255,255,255,0.55)',
  },
  // Night: lightness rises with the value, so the planet glows where it's hot, wet or a good time to go.
  dark: {
    temp: (t) => plasma(0.06 + t * 0.9),
    rain: ramp(['#13213d', '#1b4f8a', '#2b8fd0', '#5fd3f0', '#d4fbff']),
    best: { best: '#ffd66e', okay: '#8a6b33', avoid: '#2a3150' },
    visa: { home: '#ff9de2', free: '#e6fbff', voa: '#8fd8ff', evisa: '#4a8ee6', sticker: '#4b3f8f', none: '#2a1d36' },
    none: '#111a2e',
  },
};

export const colourOf = (v: Value, layer: Layer, pal: Palette): string => {
  if (layer === 'mine') return v === 'wishlist' ? 'url(#mm-wish)' : 'url(#mm-foil)'; // travel/MyMap.tsx defines both and reveals visited countries on top
  if (v === undefined) return pal.none;
  if (layer === 'temp' || layer === 'rain') return pal[layer](toT[layer](v as number));
  return layer === 'best' ? pal.best[v as Best] : pal.visa[v as VisaKind];
};

export const formatValue = (v: Value, layer: Layer): string => {
  if (layer === 'mine') return v === 'visited' ? 'Been here' : v === 'wishlist' ? 'On your wishlist' : 'Not yet';
  if (v === undefined) return 'No data yet';
  if (layer === 'temp') return `${v}°C`;
  if (layer === 'rain') return `${v} mm`;
  return layer === 'best' ? BEST_LABEL[v as Best] : VISA_LABEL[v as VisaKind];
};

// [background top-left, background bottom-right, accent, ink] per month, northern-hemisphere feel.
// Dark mode derives its colours from the accent in index.css.
export const MONTH_PALETTE = [
  ['#eef3fb', '#c8d5ea', '#4a6fa5', '#1d2a44'], ['#f1eef8', '#d3cbe6', '#6b5aa6', '#241f3d'],
  ['#fdf0f3', '#d8ecd8', '#c2577a', '#2e2430'], ['#fef6e9', '#cfe9d2', '#3f8f5e', '#22332a'],
  ['#f6fadf', '#bfe4c6', '#5a8f2c', '#26331f'], ['#fff8db', '#bde7ef', '#c98a00', '#2f2a14'],
  ['#fff1cc', '#a9dcea', '#d9730d', '#33240f'], ['#ffe9c2', '#f5c58f', '#c8501b', '#3a2312'],
  ['#fbecd3', '#e8c39a', '#b0612a', '#35240f'], ['#f7dcc0', '#d39a7a', '#a8432a', '#2f1a12'],
  ['#ece3da', '#b9aa9c', '#7a5c48', '#2a211b'], ['#e9eef5', '#bcc8da', '#3d5a80', '#1b2433'],
];
export const SEASON = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter'];
export const OPPOSITE: Record<string, string> = { Winter: 'Summer', Summer: 'Winter', Spring: 'Autumn', Autumn: 'Spring' };

/** Polar geometry for the year rings: angle 0 is 12 o'clock, clockwise. */
export const pt = (r: number, a: number) => `${r * Math.sin(a)},${-r * Math.cos(a)}`;
export const sector = (r0: number, r1: number, a0: number, a1: number) =>
  `M${pt(r1, a0)}A${r1},${r1} 0 0 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0},${r0} 0 0 0 ${pt(r0, a0)}Z`;

/** Latitude where the sun is overhead at noon, mid-month (solar declination). */
export const sunLat = (m: number) => 23.44 * Math.sin((2 * Math.PI * ((m - 1) * 30.4 + 15 - 80)) / 365);

export const flag = (iso2?: string) => (iso2 ? String.fromCodePoint(...[...iso2].map((c) => 127397 + c.charCodeAt(0))) : '');

/** "Mar–May, Oct–Nov" from the months rated best, wrapping across December. */
export const bestMonths = (c: CountryData): string => {
  const best = MONTHS.map((m) => c.monthlyData[m]?.bestTime === 'best');
  if (best.every(Boolean)) return 'All year';
  if (!best.some(Boolean)) return 'None';
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    if (!best[i] || best[(i + 11) % 12]) continue;
    let j = i;
    while (best[(j + 1) % 12]) j++;
    out.push(j === i ? MONTHS[i].slice(0, 3) : `${MONTHS[i].slice(0, 3)}–${MONTHS[j % 12].slice(0, 3)}`);
  }
  return out.join(', ');
};
