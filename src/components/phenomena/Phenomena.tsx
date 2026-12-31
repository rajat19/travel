// Seasonal phenomena (#10): map markers, the legend's toggle and list, and "Happening here" for the drawer and country page.
import React from 'react';
import { X } from 'lucide-react';
import type { GeoProjection } from 'd3-geo';
import { findCountry } from '@/lib/data';
import { KINDS, isOn, whenLabel, type Phenomenon } from '@/lib/phenomena';
import { MONTHS } from '@/components/map/theme';
import './phenomena.css';

const Icon = ({ p }: { p: Phenomenon }) => <span className={`ph-ic ph-${p.kind}`} aria-hidden="true">{KINDS[p.kind].icon}</span>;
const Source = ({ p }: { p: Phenomenon }) => <a href={p.source} target="_blank" rel="noreferrer">Source</a>;

/** Markers inside the map's zoom group. They keep their screen size at any zoom (--k is the zoom scale). */
export const PhenomenaMarkers: React.FC<{ list: Phenomenon[]; m: number; picked: string; project: GeoProjection; onPick: (id: string) => void }> = ({ list, m, picked, project, onPick }) => (
  <g className="ph-markers">
    {/* The picked one last, so it draws on top. */}
    {[...list].sort((a, b) => Number(a.id === picked) - Number(b.id === picked)).flatMap((p, i) => (p.points ?? p.countries.map((c) => findCountry(c)?.centroid).filter((c) => !!c)).map(([lat, lon], j) => {
      const xy = project([lon, lat]);
      return xy && (
        <g key={`${p.id}-${j}`} transform={`translate(${xy})`}
          className={`ph ph-${p.kind}${p.id === picked ? ' on' : ''}${isOn(p, m) ? '' : ' off'}`}
          // One tab stop per phenomenon; the legend's list reaches them all too.
          {...(j === 0 ? { tabIndex: 0, role: 'button', 'aria-pressed': p.id === picked, 'aria-label': `${p.name}, ${whenLabel(p)}` } : {})}
          onClick={() => onPick(p.id)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(p.id); } }}>
          <title>{`${p.name} · ${whenLabel(p)}`}</title>
          <g className="ph-k">
            <g className="ph-pop" style={{ animationDelay: `${(i % 8) * 40}ms` }}>
              <circle className="ph-pulse" r={10} style={{ animationDelay: `${(i % 5) * 0.5}s` }} />
              <circle className="ph-dot" r={10} />
              <text className="ph-glyph" dy="0.36em">{KINDS[p.kind].icon}</text>
            </g>
          </g>
        </g>
      );
    }))}
  </g>
);

/** Under the legend: the toggle, the picked phenomenon, and this month's list (keyboard and screen-reader route to every marker). */
export const PhenomenaPanel: React.FC<{ on: boolean; list: Phenomenon[] | null; m: number; picked?: Phenomenon; onToggle: () => void; onPick: (id: string) => void }> = ({ on, list, m, picked, onToggle, onPick }) => {
  const now = list?.filter((p) => isOn(p, m)) ?? [];
  return (
    <div className="ph-panel">
      <button type="button" className="ph-toggle" aria-pressed={on} onClick={onToggle}>
        <span aria-hidden="true">✦</span> Seasonal events{list && <em>{now.length} in {MONTHS[m - 1].slice(0, 3)}</em>}
      </button>
      {on && picked && (
        <div className={`ph-card ph-${picked.kind}`}>
          <p><Icon p={picked} /><b>{picked.name}</b><button type="button" className="ph-x" onClick={() => onPick(picked.id)} aria-label="Clear"><X size={14} /></button></p>
          <p className="ph-when">{KINDS[picked.kind].label} · {whenLabel(picked)}{isOn(picked, m) ? '' : ` · not in ${MONTHS[m - 1]}`}</p>
          <p className="ph-note">{picked.note} <Source p={picked} /></p>
        </div>
      )}
      {on && !!now.length && (
        <details className="ph-list">
          <summary>All {now.length} in {MONTHS[m - 1]}</summary>
          <ul>
            {now.map((p) => (
              <li key={p.id}>
                <button type="button" aria-pressed={p.id === picked?.id} onClick={() => onPick(p.id)}><Icon p={p} />{p.name}<small>{whenLabel(p)}</small></button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

/** "Happening here in <month>", then the rest of the country's year. Nothing at all when the country has none. */
export const HappeningHere: React.FC<{ iso3?: string; m: number; list: Phenomenon[] | null; picked?: string; onPick?: (p: Phenomenon) => void; className?: string }> = ({ iso3, m, list, picked, onPick, className }) => {
  const here = (iso3 && list?.filter((p) => p.countries.includes(iso3))) || [];
  if (!here.length) return null;
  const now = here.filter((p) => isOn(p, m)), later = here.filter((p) => !isOn(p, m));
  const name = (p: Phenomenon) => (
    onPick
      ? <button type="button" aria-pressed={picked === undefined ? undefined : p.id === picked} onClick={() => onPick(p)}><Icon p={p} /><b>{p.name}</b><small>{whenLabel(p)}</small></button>
      : <span><Icon p={p} /><b>{p.name}</b><small>{whenLabel(p)}</small></span>
  );
  return (
    <section className={className}>
      <p className="eyebrow">Happening here in {MONTHS[m - 1]}</p>
      {now.length ? (
        <ul className="ph-here">{now.map((p) => <li key={p.id}>{name(p)}<p className="ph-note">{p.note} <Source p={p} /></p></li>)}</ul>
      ) : <p className="ph-none">Nothing on our list this month.</p>}
      {!!later.length && (
        <>
          <p className="ph-later">Other times of year</p>
          <ul className="ph-here">{later.map((p) => <li key={p.id}>{name(p)}</li>)}</ul>
        </>
      )}
    </section>
  );
};
