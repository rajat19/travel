import React, { useState } from 'react';
import { BEST_LABEL, BEST_ORDER, Layer, Palette, TICKS, VISA_LABEL, VISA_ORDER, Value, fromT, toT } from './theme';

type Match = ((v: Value) => boolean) | null;

interface Props {
  layer: Layer;
  month: string;
  pal: Palette;
  counts: Map<Value, number>;
  climateCount: number;
  passportLabel: string; // '' until a passport is chosen
  passportError: string | null; // the chosen passport's visa file failed; the picker still works
  visaLoading: boolean; // the chosen passport's visa file is still loading
  playing: boolean; // quiet the live region while the year plays
  hoverValue: Value;
  onSpotlight: (match: Match) => void;
  onPickPassport: () => void;
  children?: React.ReactNode; // extra controls under the legend, outside its live region
}

const TITLES: Record<Layer, string> = { temp: 'Daytime warmth', rain: 'Rainfall', best: 'Best time to go', visa: 'Visa access', mine: 'My map' };

export const MapLegend: React.FC<Props> = ({ layer, month, pal, counts, climateCount, passportLabel, passportError, visaLoading, playing, hoverValue, onSpotlight, onPickPassport, children }) => {
  const [scrub, setScrub] = useState<number | null>(null);
  const continuous = layer === 'temp' || layer === 'rain';
  let body: React.ReactNode;
  let note = '';

  if (continuous) {
    const ticks = TICKS[layer];
    const stops = Array.from({ length: 13 }, (_, i) => pal[layer](i / 12)).join(',');
    const ptr = scrub ?? (typeof hoverValue === 'number' ? hoverValue : null);
    // Scrub the ramp to spotlight every country near that value.
    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      const v = fromT[layer]((e.clientX - r.left) / r.width);
      const tol = layer === 'temp' ? 3 : Math.max(10, v * 0.25);
      setScrub(v);
      onSpotlight((x) => typeof x === 'number' && Math.abs(x - v) <= tol);
    };
    const onLeave = () => { setScrub(null); onSpotlight(null); };
    body = (
      <div className="lg-ramp-wrap">
        <div className="lg-ramp" style={{ background: `linear-gradient(90deg, ${stops})` }} onPointerMove={onMove} onPointerLeave={onLeave} />
        {ptr !== null && <span className="lg-ptr" style={{ left: `${Math.max(0, Math.min(1, toT[layer](ptr))) * 100}%` }} />}
        <div className="lg-ticks" aria-hidden="true">
          {ticks.map((t, i) => (
            <span key={t} style={{ left: `${toT[layer](t) * 100}%` }}>
              {layer === 'temp' ? `${t}°` : t}{i === ticks.length - 1 ? (layer === 'temp' ? '+' : '+ mm') : ''}
            </span>
          ))}
        </div>
      </div>
    );
    note = `${layer === 'temp' ? 'Average daytime high' : 'Average rainfall'} in ${month} · ${climateCount} countries with climate data`;
  } else if (layer === 'visa' && passportLabel && visaLoading) {
    body = <p className="lg-note">Loading visa data…</p>;
  } else if (layer === 'visa' && passportLabel && passportError) {
    body = <p className="lg-error">Couldn't load this passport's visa data ({passportError}). Pick another passport, or reload to retry.</p>;
  } else if (layer === 'visa' && !passportLabel) {
    body = <button type="button" className="link-btn" onClick={onPickPassport}>Choose your passport to see where you can go →</button>;
  } else {
    const order: Value[] = layer === 'best' ? BEST_ORDER : VISA_ORDER;
    const label = (k: Value) => (layer === 'best' ? BEST_LABEL[k as keyof typeof BEST_LABEL] : VISA_LABEL[k as keyof typeof VISA_LABEL]);
    const colour = (k: Value) => (layer === 'best' ? pal.best[k as keyof typeof pal.best] : pal.visa[k as keyof typeof pal.visa]);
    body = (
      <ul className="lg-items">
        {order.map((k) => (
          <li key={String(k)}>
            {/* Hover or focus spotlights the matching countries. */}
            <button type="button"
              onPointerEnter={() => onSpotlight((v) => v === k)} onPointerLeave={() => onSpotlight(null)}
              onFocus={() => onSpotlight((v) => v === k)} onBlur={() => onSpotlight(null)}>
              <i style={{ background: colour(k) }} />{label(k)}<em>{counts.get(k) ?? 0}</em>
            </button>
          </li>
        ))}
      </ul>
    );
    note = layer === 'best'
      ? `How ${month} rates for a trip · ${climateCount} countries rated`
      : `From a ${passportLabel} passport · ${[...counts].reduce((n, [k, c]) => (k && k !== 'home' ? n + c : n), 0)} destinations`;
  }

  return (
    <section className="legend glass">
      <div aria-live={playing ? 'off' : 'polite'}>
        <h3>{TITLES[layer]}{layer === 'visa' ? '' : ` · ${month}`}</h3>
        {body}
        {note && <p className="lg-note">{note} · <a href="https://github.com/rajat19/travel">GitHub</a></p>}
      </div>
      {children}
    </section>
  );
};
