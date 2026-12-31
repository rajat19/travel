// Personal travel map (#9): mark buttons, the scratch-off My map layer and its legend.
import React, { memo, useEffect, useMemo, useState } from 'react';
import type { geoPath } from 'd3-geo';
import { Download } from 'lucide-react';
import { loadRegistry, type CountryEntry } from '@/lib/data';
import { CONTINENT_COUNT, Mark, formatPercent, markOf, travelStats } from '@/lib/travel';
import { setMark, useTravel } from '@/hooks/useTravel';
import type { Place } from '../map/theme';
import { MINE, PosterFormat, downloadPoster, mineDefs } from './poster';
import './travel.css';

/** "Been here" and "Want to go" toggles for one country, in the drawer and on the country page. */
export const MarkButtons: React.FC<{ iso3?: string; name: string }> = ({ iso3, name }) => {
  const mark = markOf(useTravel(), iso3);
  if (!iso3) return null;
  const toggle = (m: Mark) => setMark(iso3, mark === m ? null : m);
  return (
    <div className="mm-marks" role="group" aria-label={`Your travels: ${name}`}>
      <button type="button" className="mm-v" aria-pressed={mark === 'visited'} onClick={() => toggle('visited')}>✓ Been here</button>
      <button type="button" className="mm-w" aria-pressed={mark === 'wishlist'} onClick={() => toggle('wishlist')}>☆ Want to go</button>
    </div>
  );
};

// A scribble over the unit square, about 10.86 long (travel.css dashes it by that). This wide, it covers the box by the time it ends.
const SCRATCH = 'M-.1 0L1.1 .1L-.1 .25L1.1 .35L-.1 .5L1.1 .6L-.1 .75L1.1 .85L-.1 1L1.1 1.1';

/**
 * Drawn inside the map's zoom group, over the countries, which take the foil and wishlist fills defined here.
 * Each visited country is revealed by the scribble stretched over its bounding box and clipped to its shape. It animates when it mounts,
 * so a new mark scratches off on its own and entering the layer scratches them all. (Not a mask: Chrome doesn't repaint animated mask content.)
 */
export const MyMapLayer = memo(({ places, path, dark }: { places: Place[]; path: ReturnType<typeof geoPath>; dark: boolean }) => {
  const travel = useTravel();
  const c = MINE[dark ? 'dark' : 'light'];
  const visited = new Set(travel.visited);
  return (
    <g className="mm-layer" aria-hidden="true">
      <defs dangerouslySetInnerHTML={{ __html: mineDefs(c) }} />
      {places.map((p, i) => {
        if (!p.iso3 || !visited.has(p.iso3)) return null;
        const [[x0, y0], [x1, y1]] = path.bounds(p.feature);
        return (
          <g key={i}>
            <clipPath id={`mm-c${i}`}><path d={path(p.feature) ?? ''} /></clipPath>
            <g clipPath={`url(#mm-c${i})`}>
              <path className="mm-scratch" d={SCRATCH} stroke={c.visited} transform={`translate(${x0} ${y0}) scale(${x1 - x0} ${y1 - y0})`} />
            </g>
          </g>
        );
      })}
    </g>
  );
});

const DRAWING = 'Drawing your poster…';

/** Takes the legend's place on the My map layer: the key, the stats and the poster downloads. */
export const MyMapLegend: React.FC<{ places: Place[]; dark: boolean }> = ({ places, dark }) => {
  const travel = useTravel();
  const [registry, setRegistry] = useState<CountryEntry[]>([]);
  useEffect(() => { loadRegistry().then(setRegistry, () => {}); }, []); // already loaded by the map's climate data
  const s = useMemo(() => travelStats(travel, registry), [travel, registry]);
  const [status, setStatus] = useState('');
  const poster = (f: PosterFormat) => {
    setStatus(DRAWING);
    downloadPoster(f, places, travel, s, dark).then(() => setStatus(''), (e: Error) => setStatus(`Couldn't make the poster: ${e.message}`));
  };
  const c = MINE[dark ? 'dark' : 'light'];
  return (
    <section className="legend glass mm-legend">
      <h3>My map</h3>
      <ul className="mm-key">
        <li><i style={{ background: c.visited }} />Been here</li>
        <li><i style={{ background: `repeating-linear-gradient(45deg, ${c.wish} 0 3px, ${c.foil[1]} 3px 6px)` }} />Want to go</li>
        <li><i style={{ background: `linear-gradient(135deg, ${c.foil.join(', ')})` }} />Not yet</li>
      </ul>
      <dl className="mm-stats">
        <div><dt>{s.visited === 1 ? 'country' : 'countries'}</dt><dd>{s.visited}</dd></div>
        <div><dt>of the world</dt><dd>{formatPercent(s.percent)}</dd></div>
        <div><dt>continents</dt><dd>{s.continents}<small>/{CONTINENT_COUNT}</small></dd></div>
        <div><dt>wishlist</dt><dd>{s.wishlist}</dd></div>
      </dl>
      {!s.visited && !s.wishlist && <p className="mm-hint">Open a country and tap “Been here” to scratch it off.</p>}
      <div className="mm-poster" role="group" aria-label="Download your year-in-travel poster">
        <span>Poster</span>
        {(['portrait', 'landscape'] as const).map((f) => (
          <button key={f} type="button" onClick={() => poster(f)} disabled={status === DRAWING} aria-label={`Download a ${f} poster (PNG)`}>
            <Download size={13} aria-hidden="true" /> {f === 'portrait' ? 'Portrait' : 'Landscape'}
          </button>
        ))}
      </div>
      <p className="mm-hint" role="status">{status}</p>
      <p className="lg-note">Out of {s.total || 'all'} countries and territories · kept on this device only</p>
    </section>
  );
};
