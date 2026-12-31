// Seasonal phenomena (#10): festivals, blooms, auroras, monsoons, storm seasons and wildlife, from data/phenomena.json.
import { MONTHS, getJson, once } from './data';

export const KINDS = {
  bloom: { label: 'Bloom', icon: '🌸' },
  aurora: { label: 'Aurora', icon: '✨' },
  monsoon: { label: 'Monsoon', icon: '🌧️' },
  storm: { label: 'Storm season', icon: '🌀' },
  wildlife: { label: 'Wildlife', icon: '🐾' },
  festival: { label: 'Festival', icon: '🎉' },
} as const;
export type Kind = keyof typeof KINDS;

export interface Phenomenon {
  id: string;
  name: string;
  kind: Kind;
  countries: string[]; // iso3
  points?: [number, number][]; // [lat, lon] marker spots; without them the countries' centroids are used
  start: number; // 1–12, inclusive; start > end wraps the year (11 → 2 is Nov–Feb)
  end: number;
  peak?: number;
  varies?: boolean; // a lunar or moving date: start..end is the usual range
  note: string;
  source: string;
}

/** Whether month m (1–12) falls in start..end, wrapping across December. */
export const isOn = (p: Pick<Phenomenon, 'start' | 'end'>, m: number) =>
  p.start <= p.end ? m >= p.start && m <= p.end : m >= p.start || m <= p.end;

/** The months it's on, in calendar order. */
export const monthsOn = (p: Pick<Phenomenon, 'start' | 'end'>) => Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => isOn(p, m));

const short = (m: number) => MONTHS[m - 1].slice(0, 3);
/** "Nov–Feb · peak Dec · dates vary" */
export const whenLabel = (p: Phenomenon) => [
  monthsOn(p).length === 12 ? 'All year' : p.start === p.end ? short(p.start) : `${short(p.start)}–${short(p.end)}`,
  p.peak && `peak ${short(p.peak)}`,
  p.varies && 'dates vary',
].filter(Boolean).join(' · ');

export const loadPhenomena = once(() => getJson<Phenomenon[]>('phenomena.json'));
