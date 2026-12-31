import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import type { CountryData } from '@/types';
import { BEST_LABEL, MONTHS, Palette, Place, VISA_LABEL, VisaKind, bestMonths, flag } from './theme';
import { PassportOption, PassportSelect } from './CommandBar';
import { MarkButtons } from '../travel/MyMap';

interface Props {
  place?: Place;
  m: number;
  pal: Palette;
  passportLabel: string; // '' until a passport is chosen
  visa?: VisaKind;
  visaDays?: number;
  visaLoading: boolean;
  onClose: () => void;
  onMonth: (m: number) => void;
  passports: PassportOption[];
  onPassport: (iso3: string) => void;
  extra?: (place: Place) => React.ReactNode; // more sections before "Getting in"
}

const W = 320, H = 150, L = 26, R = 28, T = 10, B = 30;

/** Twelve months of day/night temperature (lines), rainfall (bars) and the best-time strip. Click a month to jump there. */
const MiniChart: React.FC<{ c: CountryData; m: number; pal: Palette; onMonth: (m: number) => void }> = ({ c, m, pal, onMonth }) => {
  const rows = MONTHS.map((k) => c.monthlyData[k]);
  const known = rows.filter(Boolean);
  const lo = Math.floor(Math.min(-5, ...known.map((r) => r.avgNightTemp)) / 10) * 10;
  const hi = Math.ceil(Math.max(35, ...known.map((r) => r.avgDayTemp)) / 10) * 10;
  const rMax = Math.max(150, ...known.map((r) => r.rainfall));
  const bw = (W - L - R) / 12;
  const x = (i: number) => L + i * bw + bw / 2;
  const yT = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - B - T);
  const yR = (v: number) => H - B - (v / rMax) * (H - B - T - 30);
  // A new segment starts after each month with no data, so the line breaks there instead of bridging the gap.
  const line = (k: 'avgDayTemp' | 'avgNightTemp') => rows.map((r, i) => (r ? `${rows[i - 1] ? 'L' : 'M'}${x(i)},${yT(r[k])}` : '')).join('');
  const tTicks = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10).filter((_, i, a) => a.length < 6 || i % 2 === 0);
  return (
    <svg className="mini" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Monthly temperature and rainfall in ${c.name}`}>
      <rect className="mini-hl" x={x(m - 1) - bw / 2} width={bw} y={T - 6} height={H - B - T + 22} rx={4} />
      {rows.map((r, i) => r && <rect key={i} className="mini-rain" x={x(i) - bw * 0.32} width={bw * 0.64} y={yR(r.rainfall)} height={yR(0) - yR(r.rainfall)} rx={1.5} />)}
      <path className="mini-night" d={line('avgNightTemp')} />
      <path className="mini-day" d={line('avgDayTemp')} />
      {rows[m - 1] && <circle className="mini-dot" cx={x(m - 1)} cy={yT(rows[m - 1].avgDayTemp)} r={3.5} />}
      {rows.map((r, i) => r && <rect key={i} x={x(i) - bw * 0.32} width={bw * 0.64} y={H - B + 4} height={5} rx={1} fill={pal.best[r.bestTime]} />)}
      <g className="mini-axis">
        {MONTHS.map((k, i) => <text key={k} x={x(i)} y={H - 8} textAnchor="middle">{k[0]}</text>)}
        {tTicks.map((t) => <text key={t} x={L - 6} y={yT(t) + 3} textAnchor="end">{t}°</text>)}
        {[0, Math.round(rMax / 2), Math.round(rMax)].map((t) => <text key={t} x={W - R + 6} y={yR(t) + 3}>{t}</text>)}
      </g>
      {MONTHS.map((k, i) => (
        <rect key={k} x={x(i) - bw / 2} width={bw} y={0} height={H} fill="transparent" className="mini-hit" onClick={() => onMonth(i + 1)}>
          <title>{rows[i] ? `${k}: ${rows[i].avgDayTemp}° / ${rows[i].avgNightTemp}°, ${rows[i].rainfall} mm` : `${k}: no data`}</title>
        </rect>
      ))}
    </svg>
  );
};

export const CountryDrawer: React.FC<Props> = ({ place: current, m, pal, passportLabel, visa, visaDays, visaLoading, onClose, onMonth, passports, onPassport, extra }) => {
  const [tall, setTall] = useState(false);
  // Keep the last country rendered while the drawer slides out.
  const last = useRef(current);
  if (current) last.current = current;
  const place = last.current;
  // Move focus into the drawer when a country opens, and back to where it came from when it closes.
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const key = current?.key;
  useEffect(() => {
    if (key) {
      const active = document.activeElement as HTMLElement | null;
      if (!active?.closest('.drawer')) opener.current = active;
      heading.current?.focus({ preventScroll: true });
    } else if (opener.current) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [key]);
  const passportParam = useSearchParams()[0].get('p');
  const month = MONTHS[m - 1];
  const c = place?.climate;
  const d = c?.monthlyData[month];
  return (
    <aside className={`drawer glass${current ? ' open' : ''}${tall ? ' tall' : ''}`} aria-label="Country details" aria-hidden={!current}>
      <button type="button" className="grip" onClick={() => setTall(!tall)} aria-label={tall ? 'Collapse' : 'Expand'} />
      {place && (
        <div className="drawer-body">
          <header>
            <span className="flag">{flag(place.iso2)}</span>
            <div>
              <h2 ref={heading} tabIndex={-1}>{place.name}</h2>
              {c && <p className="sub">Best months: <b>{bestMonths(c)}</b></p>}
              {place.iso3 && (
                <Link className="open-page" to={`/country/${place.iso3.toLowerCase()}/?${new URLSearchParams(passportParam ? { m: String(m), p: passportParam } : { m: String(m) })}`}>
                  Open full page →
                </Link>
              )}
              <MarkButtons iso3={place.iso3} name={place.name} />
            </div>
            <button type="button" className="close" onClick={onClose} aria-label="Close"><X size={20} /></button>
          </header>
          {c && d ? (
            <>
              <section className="now">
                <p className="eyebrow">In {month}</p>
                <p className="big"><span>{d.avgDayTemp}°</span><small>/ {d.avgNightTemp}° nights</small></p>
                <p className="facts"><span>{d.rainfall} mm rain</span><span className={`badge best-${d.bestTime}`}>{BEST_LABEL[d.bestTime]}</span></p>
                {d.description && <p className="desc">{d.description}</p>}
              </section>
              <section>
                <p className="eyebrow">The year in {place.name}</p>
                <MiniChart c={c} m={m} pal={pal} onMonth={onMonth} />
                <p className="mini-key"><i className="k-day" />Day °C <i className="k-night" />Night °C <i className="k-rain" />Rain mm</p>
              </section>
              {!!c.regions?.length && (
                <section>
                  <p className="eyebrow">Regions in {month}</p>
                  {c.regions.map((r) => {
                    const rd = r.monthlyData[month];
                    return rd && (
                      <div key={r.name} className="region">
                        <span><b>{r.name}</b><small>{r.description}</small></span>
                        <span>{rd.avgDayTemp}°</span>
                        <span className={`badge best-${rd.bestTime}`}>{BEST_LABEL[rd.bestTime]}</span>
                      </div>
                    );
                  })}
                </section>
              )}
            </>
          ) : (
            <section className="now"><p className="desc">{c ? `No climate data for ${month} yet.` : `Climate data for ${place.name} is coming soon.`}</p></section>
          )}
          {extra?.(place)}
          <section>
            <p className="eyebrow">Getting in</p>
            <div className="visa-line">
              {!passportLabel ? (
                <label className="passport">
                  <span>Your passport, for entry rules</span>
                  <PassportSelect id="drawer-passport" passport="" passports={passports} onPassport={onPassport} />
                </label>
              ) : visa === 'home' ? (
                <span><b>Home turf.</b> This is your passport country.</span>
              ) : visaLoading ? (
                <span>Loading visa data…</span>
              ) : (
                <>
                  <span className={`badge visa-${visa ?? 'na'}`}>{visa ? VISA_LABEL[visa] : 'No data'}</span>
                  {visaDays ? <span>up to {visaDays} days</span> : null}
                  <small>with a {passportLabel} passport</small>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </aside>
  );
};
