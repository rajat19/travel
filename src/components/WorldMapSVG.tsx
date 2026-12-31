import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { geoEqualEarth, geoGraticule10, geoPath, type GeoProjection } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, ZoomBehavior } from 'd3-zoom';
import 'd3-transition';
import { Minus, Plus, Maximize2 } from 'lucide-react';
import type { Place } from './map/theme';

const SPHERE = { type: 'Sphere' } as const;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = (w: number) => w < 720;
// Space the floating UI takes: command bar on top (desktop) or bottom (phones), legend on top (phones).
const pads = (mobile: boolean) => (mobile ? { top: 70, bottom: 150 } : { top: 84, bottom: 24 });

interface Props {
  places: Place[];
  fills: string[];
  dimmed: boolean[] | null;
  selected: string;
  sunLat: number;
  onSelect: (key: string) => void;
  onHover: (index: number | null) => void;
  tipRef: React.RefObject<HTMLDivElement>;
  overlay?: (path: ReturnType<typeof geoPath>) => React.ReactNode; // drawn over the countries and under the selection (the My map layer)
  markers?: (project: GeoProjection) => React.ReactNode; // drawn on top of everything (seasonal phenomena), zooms with the map
}

// Memoised so hover, tooltip and drawer updates never re-render ~240 country paths.
const CountryPaths = memo(({ places, paths, fills, dimmed }: { places: Place[]; paths: string[]; fills: string[]; dimmed: boolean[] | null }) => (
  <g className="countries">
    {paths.map((d, i) => (
      <path key={i} d={d} fill={fills[i]} data-i={i} tabIndex={0} role="button" aria-label={places[i].name}
        className={dimmed?.[i] ? 'country dim' : 'country'} />
    ))}
  </g>
));

export const WorldMapSVG: React.FC<Props> = ({ places, fills, dimmed, selected, sunLat, onSelect, onHover, tipRef, overlay, markers }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrapRef.current!);
    return () => ro.disconnect();
  }, []);

  // The projection is rebuilt only when the viewport size changes.
  const { projection, path } = useMemo(() => {
    const projection = geoEqualEarth();
    if (size) {
      const { top, bottom } = pads(isMobile(size.w));
      projection.fitExtent([[16, top], [size.w - 16, size.h - bottom]], SPHERE);
    }
    return { projection, path: geoPath(projection) };
  }, [size]);
  const paths = useMemo(() => places.map((p) => path(p.feature) ?? ''), [places, path]);
  const sphere = useMemo(() => ({ outline: path(SPHERE) ?? '', graticule: path(geoGraticule10()) ?? '' }), [path]);

  useEffect(() => {
    const svg = svgRef.current!;
    const z = zoom<SVGSVGElement, unknown>().scaleExtent([1, 8]).on('zoom', (e) => {
      gRef.current!.setAttribute('transform', e.transform.toString());
      wrapRef.current!.style.setProperty('--k', String(e.transform.k));
    });
    zoomRef.current = z;
    select(svg).call(z);
    // Stop a running fly-to too: leaving the map mid-flight (e.g. "Open full page") would tick on with null refs.
    return () => { select(svg).interrupt().on('.zoom', null); };
  }, []);

  // Reset the view on resize. Portrait phones start zoomed into the old world instead of a thin strip.
  const resetView = React.useCallback(() => {
    if (!size) return;
    // Pan room beyond the edges so a country flown clear of the drawer stays there when you drag or scroll.
    const pad = isMobile(size.w) ? size.h * 0.6 : 420;
    const z = zoomRef.current!.extent([[0, 0], [size.w, size.h]]).translateExtent([[-pad, -pad], [size.w + pad, size.h + pad]]);
    const { top, bottom } = pads(isMobile(size.w));
    const [[, y0], [, y1]] = path.bounds(SPHERE);
    const k = isMobile(size.w) ? Math.min(3, Math.max(1, ((size.h - top - bottom) / (y1 - y0)) * 0.9)) : 1;
    const [cx, cy] = projection([45, 25])!;
    select(svgRef.current!).call(z.transform, k > 1 ? zoomIdentity.translate(size.w / 2, (top + size.h - bottom) / 2).scale(k).translate(-cx, -cy) : zoomIdentity);
  }, [size, path, projection]);
  useEffect(resetView, [resetView]);

  // The selected country's largest shape (Australia also has Ashmore and Cartier).
  const sel = useMemo(() => {
    const idx = places.flatMap((p, i) => (p.key === selected ? [i] : []));
    return idx.sort((a, b) => path.area(places[b].feature) - path.area(places[a].feature));
  }, [places, selected, path]);

  // Fly the selected country clear of the drawer: right panel on desktop, bottom sheet on phones.
  useEffect(() => {
    if (!size || !sel.length) return;
    const svg = svgRef.current!;
    const t = zoomTransform(svg);
    const [cx, cy] = path.centroid(places[sel[0]].feature);
    const [x, y] = t.apply([cx, cy]);
    const mobile = isMobile(size.w);
    if (mobile ? y < size.h * 0.36 : x < size.w - 440) return;
    const k = Math.max(t.k, mobile ? 2.2 : 1.6);
    const to = mobile ? [size.w / 2, size.h * 0.22] : [(size.w - 420) / 2, size.h / 2];
    select(svg).transition().duration(reduceMotion() ? 0 : 750)
      .call(zoomRef.current!.transform, zoomIdentity.translate(to[0], to[1]).scale(k).translate(-cx, -cy));
  }, [sel, size, path, places]);

  const sun = useMemo(() => {
    const line = path({ type: 'LineString', coordinates: Array.from({ length: 121 }, (_, i) => [-180 + i * 3, sunLat]) }) ?? '';
    const [x, y] = projection([-172, sunLat]) ?? [0, 0];
    return { line, x, y, label: `☀ Sun overhead · ${Math.abs(sunLat).toFixed(0)}°${sunLat >= 0 ? 'N' : 'S'}` };
  }, [path, projection, sunLat]);

  const indexOf = (e: React.SyntheticEvent) => {
    const i = (e.target as Element).getAttribute?.('data-i');
    return i === null || i === undefined ? null : Number(i);
  };
  const zoomBy = (f: number) => select(svgRef.current!).transition().duration(reduceMotion() ? 0 : 300).call(zoomRef.current!.scaleBy, f);

  return (
    <div ref={wrapRef} className="map-wrap" aria-label="World map">
      <svg
        ref={svgRef}
        className="map-svg"
        viewBox={size ? `0 0 ${size.w} ${size.h}` : undefined}
        onPointerOver={(e) => e.pointerType === 'mouse' && onHover(indexOf(e))}
        onPointerLeave={() => onHover(null)}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' && tipRef.current) tipRef.current.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
        }}
        onClick={(e) => {
          const i = indexOf(e);
          // e.detail counts clicks: a double-click's second click would close the drawer the first one opened.
          if (i !== null && e.detail < 2) onSelect(places[i].key === selected ? '' : places[i].key);
        }}
        onKeyDown={(e) => {
          const i = indexOf(e);
          if (i !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(places[i].key); }
        }}
      >
        <defs>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="atmo" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" /></filter>
        </defs>
        <g ref={gRef}>
          <path d={sphere.outline} className="map-atmo" />
          <path d={sphere.outline} className="map-sphere" />
          <path d={sphere.graticule} className="map-graticule" />
          <CountryPaths places={places} paths={paths} fills={fills} dimmed={dimmed} />
          {overlay?.(path)}
          {sel.map((i) => <path key={i} d={paths[i]} className="country-sel" />)}
          <path d={sun.line} className="sunline" />
          <text x={sun.x} y={sun.y - 6} className="sunlabel">{sun.label}</text>
          {size && markers?.(projection)}
        </g>
      </svg>
      <div className="zoomctl" role="group" aria-label="Zoom">
        <button type="button" className="glass" onClick={() => zoomBy(1.6)} aria-label="Zoom in"><Plus size={16} /></button>
        <button type="button" className="glass" onClick={() => zoomBy(0.625)} aria-label="Zoom out"><Minus size={16} /></button>
        <button type="button" className="glass" onClick={resetView} aria-label="Reset view"><Maximize2 size={14} /></button>
      </div>
    </div>
  );
};
