import React from 'react';
import type { CountryData } from '@/types';
import { BEST_LABEL, MONTHS, Palette, sector, toT } from '../map/theme';

interface Props {
  c?: CountryData;
  pal: Palette;
  m?: number; // selected month, 1-12
  onMonth?: (m: number) => void;
}

const SEG = (2 * Math.PI) / 12, GAP = 0.02;
const RAIN0 = 46, RAIN1 = 92, T0 = 102, T1 = 172, COMFORT = 192, LABEL = 220;
const span = (i: number) => [i * SEG - SEG / 2 + GAP, i * SEG + SEG / 2 - GAP] as const;
const at = (r: number, a: number) => ({ x: r * Math.sin(a), y: -r * Math.cos(a) });
const centred = { textAnchor: 'middle', dominantBaseline: 'central' } as const;

/**
 * The year as a ring, January at the top. From the inside out: rain bars, the night-to-day temperature band
 * (filled with the temperature scale, so its colour reads as a thermometer), and the comfort band, as thick as
 * the month's comfort score and coloured by its rating. The best months get a highlighted wedge.
 * Static props only, so scripts/build_pages.ts renders the same ring into the OG share image.
 */
export const RadialYear: React.FC<Props> = ({ c, pal, m, onMonth }) => {
  const rows = MONTHS.map((k) => c?.monthlyData[k]);
  const known = rows.filter(Boolean);
  const lo = Math.floor(Math.min(-5, ...known.map((r) => r.avgNightTemp)) / 10) * 10;
  const hi = Math.ceil(Math.max(35, ...known.map((r) => r.avgDayTemp)) / 10) * 10;
  const rainMax = Math.max(150, ...known.map((r) => r.rainfall));
  const rT = (t: number) => T0 + ((t - lo) / (hi - lo)) * (T1 - T0);
  const rR = (mm: number) => RAIN0 + (mm / rainMax) * (RAIN1 - RAIN0);
  const ticks = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10);
  const sel = m ? rows[m - 1] : undefined;
  return (
    <svg className="ry" viewBox="-240 -240 480 480" role="img" aria-label={`${c?.name ?? 'This country'}: temperature, rainfall and comfort by month`}>
      <defs>
        <radialGradient id="ry-temp" gradientUnits="userSpaceOnUse" cx="0" cy="0" r={T1}>
          {ticks.map((t) => <stop key={t} offset={rT(t) / T1} stopColor={pal.temp(toT.temp(t))} />)}
        </radialGradient>
      </defs>
      {rows.map((r, i) => r?.bestTime === 'best' && <path key={i} className="ry-best" d={sector(RAIN0 - 8, COMFORT + 18, i * SEG - SEG / 2, i * SEG + SEG / 2)} />)}
      {m && <path className="ry-sel" d={sector(RAIN0 - 8, COMFORT + 18, ...span(m - 1))} />}
      {ticks.map((t) => <circle key={t} className={t === 0 ? 'ry-grid ry-zero' : 'ry-grid'} r={rT(t)} />)}
      {rows.map((r, i) => r && <path key={i} className="ry-rain" d={sector(RAIN0, rR(r.rainfall), ...span(i))} />)}
      {rows.map((r, i) => r && (
        <path key={i} fill="url(#ry-temp)" d={sector(rT(Math.min(r.avgNightTemp, r.avgDayTemp)), rT(Math.max(r.avgNightTemp, r.avgDayTemp)), ...span(i))} />
      ))}
      {rows.map((r, i) => r && <text key={i} className="ry-val" {...centred} {...at(rT(Math.max(r.avgNightTemp, r.avgDayTemp)) + 9 + 5 * Math.abs(Math.sin(i * SEG)), i * SEG)}>{r.avgDayTemp}°</text>)}
      {rows.map((r, i) => r && <path key={i} fill={pal.best[r.bestTime]} d={sector(COMFORT, COMFORT + 3 + ((r.score ?? 50) / 100) * 12, ...span(i))} />)}
      {MONTHS.map((k, i) => <text key={k} className={i === (m ?? 0) - 1 ? 'ry-month on' : 'ry-month'} {...centred} {...at(LABEL, i * SEG)}>{k.slice(0, 3)}</text>)}
      {ticks.filter((t) => t % 20 === 0).map((t) => <text key={t} className="ry-tick" {...centred} {...at(rT(t), -SEG / 2)}>{t}°</text>)}
      {sel && (
        <>
          <text className="ry-cm" y={-9} {...centred}>{MONTHS[m - 1].slice(0, 3)}</text>
          <text className="ry-cv" y={12} {...centred}>{sel.avgDayTemp}° / {sel.avgNightTemp}°</text>
        </>
      )}
      {onMonth && MONTHS.map((k, i) => (
        <path key={k} className="ry-hit" d={sector(0, LABEL + 14, i * SEG - SEG / 2, i * SEG + SEG / 2)} onClick={() => onMonth(i + 1)}>
          <title>{rows[i] ? `${k}: ${rows[i].avgDayTemp}° / ${rows[i].avgNightTemp}°, ${rows[i].rainfall} mm, ${BEST_LABEL[rows[i].bestTime]} (comfort ${rows[i].score ?? '–'})` : `${k}: no data`}</title>
        </path>
      ))}
    </svg>
  );
};
