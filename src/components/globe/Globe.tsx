import React, { useEffect, useRef, useState } from 'react';
import { Deck, LinearInterpolator, _GlobeView as GlobeView, type GlobeViewState } from '@deck.gl/core';
import { GeoJsonLayer, PathLayer, SolidPolygonLayer } from '@deck.gl/layers';
import { geoEqualEarth, geoGraticule10, geoPath, type GeoProjection } from 'd3-geo';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type { Feature } from 'geojson';
import { WorldMapSVG } from '../WorldMapSVG';
import { angle, forGlobe, nightRing, rgba, subsolar } from './maths';

type Props = React.ComponentProps<typeof WorldMapSVG>;
type RGBA = [number, number, number, number];

const HOME = { longitude: 45, latitude: 20 }; // near where the 2D map centres
const TWEEN = 1200; // ms, the same 1.2 s the page palette takes between months
const SPIN = 0.004; // auto-rotate, degrees per ms: a turn every 90 s
const SPHERE = [[[-180, 90], [0, 90], [180, 90], [180, -90], [0, -90], [-180, -90]]];
const GRATICULE = geoGraticule10().coordinates;
const FLY = new LinearInterpolator(['longitude', 'latitude', 'zoom']);
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => (t >= 1 ? 1 : 0.5 - Math.cos(Math.PI * t) / 2);
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180; // the short way round
// GlobeViewport scales by 1/cos(latitude) to match Web Mercator (and its controller compensates while panning), so a zoom that
// keeps the disc one size adds log2(cos latitude), with deck's own cap at the poles.
const atLat = (lat: number) => Math.log2(Math.cos(Math.min(85.051129, Math.abs(lat)) * (Math.PI / 180)));
const LIFT = 3e4; // m: the night and the sun line float 30 km up, or they z-fight with the countries' triangles
const colour = (c: string, alpha = 1): RGBA => { const [r, g, b, a] = rgba(c); return [r, g, b, Math.round(a * alpha * 255)]; };
// Theme colours can compute to oklab() or color(srgb …) (the month accent is a color-mix), so the browser paints each into one
// pixel and the globe reads back its sRGB bytes.
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
const cssColour = (c: string, alpha = 1): RGBA => {
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = c; probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b, Math.round(a * alpha)];
};

// The view box the globe is centred in, clear of the command bar and legend, and of the drawer (right) or sheet (bottom) once a
// country is open; and the zoom that makes its disc fill that box. GlobeView's camera sits `altitude` (1.5) view heights in
// front of the globe, so a radius R in pixels shows as r = AR/√(A² + 2AR), and R = (r² + r√(r² + A²))/A. Its circumference is
// 512 px at zoom 0.
const layout = (w: number, h: number, open: boolean) => {
  const mobile = w < 720, top = mobile ? 70 : 84, bottom = mobile ? 150 : 24;
  const box = !open ? { x: 0, y: top, width: w, height: h - top - bottom }
    : mobile ? { x: 0, y: 0, width: w, height: h * 0.44 } : { x: 0, y: 0, width: w - 420, height: h };
  const r = (Math.min(box.width - 32, box.height) / 2) * 0.92, A = 1.5 * box.height, R = (r * r + r * Math.hypot(r, A)) / A;
  return { box, zoom: Math.log2((2 * Math.PI * R) / 512) };
};

// The centre the 2D map flies to, from its Equal Earth projection (already in the main chunk).
const flat = geoPath(geoEqualEarth());
const focusOf = (f: Feature) => geoEqualEarth().invert!(flat.centroid(f))!;

// Phenomena markers (#10) are SVG over the canvas. Each frame deck's viewport projects them, and points past the horizon return
// null, which the markers skip. 72° from the centre stays inside the horizon a camera 1.5 view heights away sees (75–81°).
const Markers: React.FC<{ s: { deck: Deck<GlobeView> | null; onFrame: () => void; view: GlobeViewState }; markers: NonNullable<Props['markers']> }> = ({ s, markers }) => {
  const [, tick] = useState(0);
  useEffect(() => { s.onFrame = () => tick((n) => n + 1); return () => { s.onFrame = () => {}; }; }, [s]);
  const vp = s.deck?.getViewports()[0];
  if (!vp) return null;
  const centre: [number, number] = [s.view.longitude, s.view.latitude];
  const project = (([lon, lat]: [number, number]) => {
    if (angle([lon, lat], centre) > 72) return null;
    const [x, y] = vp.project([lon, lat]);
    return [vp.x + x, vp.y + y];
  }) as unknown as GeoProjection; // markers only call it as a function
  return (
    <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
      <g style={{ pointerEvents: 'auto' }}>{markers(project)}</g>
    </svg>
  );
};

/**
 * WebGL globe (#8) with deck.gl's GlobeView: the 2D map's props (bar `overlay`: My map's scratch-off stays 2D), and the 2D map
 * again if WebGL fails. The renderer is a child, so on failure it unmounts and its loop, observer and deck all stop.
 */
export default function Globe(props: Props) {
  const [failed, setFailed] = useState(false);
  return failed ? <WorldMapSVG {...props} /> : <DeckGlobe {...props} onFail={() => setFailed(true)} />;
}

function DeckGlobe(props: Props & { onFail: () => void }) {
  const { places, fills, dimmed, selected, sunLat } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  // Everything the frame loop and deck's callbacks read. Props land here through effects, so they never rebuild deck.
  const s = useRef({
    deck: null as Deck<GlobeView> | null, w: 0, h: 0, layout: layout(1, 1, false), view: { ...HOME, zoom: 0 } as GlobeViewState, offset: 0, // the user's zoom on top of the layout's
    spin: !reduceMotion(), features: [] as Feature[], colours: [] as RGBA[], version: 0, sel: [] as Feature[],
    dec: [sunLat, sunLat], d0: 0, minute: 0, sunKey: '', night: [] as number[][][], sunLine: [] as number[][][], theme: {} as Record<string, RGBA>, themed: '', render: () => {}, onFrame: () => {},
  }).current;

  useEffect(() => { s.features = places.map((p) => forGlobe(p.feature)); s.render(); }, [places, s]);
  // Colour changes animate on the GPU (the layer's `transitions`); here they only become RGBA bytes.
  useEffect(() => {
    s.colours = fills.map((f, i) => colour(f, dimmed?.[i] ? 0.12 : 1)); s.version++; s.render();
  }, [fills, dimmed, s]);
  useEffect(() => {
    const now = performance.now(), [a, b] = s.dec;
    s.dec = [reduceMotion() ? sunLat : a + (b - a) * ease((now - s.d0) / TWEEN), sunLat]; s.d0 = now;
  }, [sunLat, s]);
  // Opening a country turns it to the front and moves the globe clear of the drawer.
  useEffect(() => {
    const idx = places.flatMap((p, i) => (p.key === selected ? [i] : [])).sort((a, b) => flat.area(places[b].feature) - flat.area(places[a].feature));
    s.sel = idx.map((i) => s.features[i] ?? forGlobe(places[i].feature));
    if (idx.length) {
      const [lon, lat] = focusOf(places[idx[0]].feature);
      s.spin = false;
      s.view = { ...s.view, longitude: s.view.longitude + wrap(lon - s.view.longitude), latitude: lat, transitionDuration: reduceMotion() ? 0 : 900, transitionInterpolator: FLY };
    }
    if (s.w) { s.layout = layout(s.w, s.h, idx.length > 0); s.view = { ...s.view, zoom: s.layout.zoom + s.offset + atLat(s.view.latitude) }; } // else the first resize lays out
    s.render();
  }, [places, selected, s]);

  useEffect(() => {
    const canvas = canvasRef.current!, root = document.documentElement;
    const deck = new Deck<GlobeView>({
      canvas, width: '100%', height: '100%', useDevicePixels: Math.min(2, devicePixelRatio || 1),
      onViewStateChange: ({ viewState, interactionState }) => {
        if (interactionState.isDragging || interactionState.isZooming || interactionState.isPanning) s.spin = false;
        if (interactionState.isZooming) s.offset = viewState.zoom - s.layout.zoom - atLat(viewState.latitude);
        s.view = viewState;
        s.render();
      },
      onHover: (info, e) => {
        if ((e.srcEvent as PointerEvent | undefined)?.pointerType === 'touch') return;
        const i = info.layer?.id === 'countries' ? info.index : -1;
        const { tipRef, onHover } = latest.current;
        if (tipRef.current) tipRef.current.style.transform = `translate(${info.x + 14}px, ${info.y + 14}px)`;
        onHover(i < 0 ? null : i);
      },
      onClick: (info, e) => {
        const i = info.layer?.id === 'countries' ? info.index : -1;
        const { places: p, selected: c, onSelect } = latest.current;
        // A double-click's second tap would close the drawer the first one opened.
        if (i >= 0 && (e.tapCount ?? 1) < 2) onSelect(p[i].key === c ? '' : p[i].key);
      },
      getCursor: ({ isDragging, isHovering }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'),
      onError: (error, layer) => {
        if (layer && !layer.id.startsWith('countries')) return; // a decorative layer's error leaves the rest drawing
        console.error('Globe: WebGL failed, showing the 2D map', error);
        latest.current.onFail();
      },
    });
    s.deck = deck;
    // deck doesn't report a lost WebGL context (a GPU reset, too many contexts), so the 2D map takes over here too.
    const lost = () => { console.error('Globe: WebGL context lost, showing the 2D map'); latest.current.onFail(); };
    canvas.addEventListener('webglcontextlost', lost);

    s.render = () => {
      if (!s.deck || !s.w) return;
      const now = performance.now(), t = s.theme, still = reduceMotion();
      const dec = s.dec[0] + (s.dec[1] - s.dec[0]) * ease((now - s.d0) / TWEEN);
      // The night moves only with the sun (a minute's turn of the Earth, or a new month), so it isn't rebuilt while the globe spins.
      const sunKey = `${dec}|${s.minute}`;
      if (sunKey !== s.sunKey) {
        s.sunKey = sunKey;
        s.night = [nightRing(subsolar(dec, new Date())).map(([x, y]) => [x, y, LIFT])];
        s.sunLine = [Array.from({ length: 361 }, (_, i) => [i - 180, dec, LIFT])];
      }
      s.deck.setProps({
        views: new GlobeView({ id: 'globe', ...s.layout.box, controller: { inertia: still ? false : 300, keyboard: false } }),
        viewState: s.view,
        layers: [
          new SolidPolygonLayer({ id: 'sphere', data: SPHERE, getPolygon: (d) => d, getFillColor: t.sphere }),
          // The tessellated countries sit a hair inside the sphere, so the graticule doesn't write depth or it would show through them.
          new PathLayer({ id: 'graticule', data: GRATICULE, getPath: (d) => d, getColor: t.grid, widthUnits: 'pixels', getWidth: 0.5, parameters: { depthWriteEnabled: false } }),
          new GeoJsonLayer({
            id: 'countries', data: s.features, pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 70],
            getFillColor: (_, { index }) => s.colours[index] ?? t.sphere, getLineColor: t.line, lineWidthUnits: 'pixels', getLineWidth: 0.6,
            updateTriggers: { getFillColor: s.version, getLineColor: s.themed },
            transitions: { getFillColor: still ? 0 : { duration: TWEEN, easing: ease } },
          }),
          new SolidPolygonLayer({ id: 'night', data: s.night, getPolygon: (d) => d, getFillColor: t.night }),
          new PathLayer({ id: 'sun', data: s.sunLine, getPath: (d) => d, getColor: t.accent, widthUnits: 'pixels', getWidth: 1.6 }),
          new GeoJsonLayer({ id: 'selected', data: s.sel, filled: false, getLineColor: t.ink, lineWidthUnits: 'pixels', getLineWidth: 2.4 }),
        ],
      });
      s.onFrame();
    };

    // The loop turns the globe, moves the sun (between months, and with the clock) and picks up theme changes; deck draws when its props change.
    let raf = 0, last = performance.now(), looked = -Infinity;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, now - last);
      last = now;
      let dirty = now - s.d0 < TWEEN;
      const minute = Math.floor(Date.now() / 60000);
      if (minute !== s.minute) { s.minute = minute; dirty = true; } // the Earth turns a quarter of a degree a minute under the sun
      if (now - looked > 250) { // reading styles forces a style recalc, so only a few times a second
        looked = now;
        const style = getComputedStyle(root), v = (k: string) => style.getPropertyValue(k).trim(), dark = root.classList.contains('dark');
        const key = ['--sphere', '--sphere-line', '--country-line', '--s-ink', '--s-accent'].map(v).join('|') + dark;
        if (key !== s.themed) {
          s.themed = key;
          s.theme = {
            sphere: cssColour(v('--sphere')), grid: cssColour(v('--sphere-line'), dark ? 0.2 : 0.7), line: cssColour(v('--country-line')),
            ink: dark ? [255, 255, 255, 255] : cssColour(v('--s-ink')), accent: cssColour(v('--s-accent')), night: dark ? [0, 2, 10, 150] : [20, 30, 60, 72],
          };
          dirty = true;
        }
      }
      if (s.spin && !reduceMotion()) { s.view = { ...s.view, longitude: s.view.longitude - SPIN * dt, transitionDuration: 0 }; dirty = true; }
      if (dirty) s.render();
    };
    raf = requestAnimationFrame(frame);

    const ro = new ResizeObserver(([e]) => {
      s.w = e.contentRect.width; s.h = e.contentRect.height;
      s.layout = layout(s.w, s.h, s.sel.length > 0);
      s.view = { ...s.view, zoom: s.layout.zoom + s.offset + atLat(s.view.latitude) };
      s.render();
    });
    ro.observe(canvas);
    return () => { canvas.removeEventListener('webglcontextlost', lost); cancelAnimationFrame(raf); ro.disconnect(); s.deck?.finalize(); s.deck = null; };
  }, [s]);

  // The buttons stop the spin, as a drag does: its per-frame view state would cancel their transitions.
  const zoomBy = (k: number) => {
    s.spin = false;
    s.offset += Math.log2(k);
    s.view = { ...s.view, zoom: s.layout.zoom + s.offset + atLat(s.view.latitude), transitionDuration: reduceMotion() ? 0 : 300, transitionInterpolator: FLY };
    s.render();
  };
  const reset = () => {
    s.spin = false;
    s.offset = 0;
    s.view = { ...HOME, longitude: s.view.longitude + wrap(HOME.longitude - s.view.longitude), zoom: s.layout.zoom + atLat(HOME.latitude), transitionDuration: reduceMotion() ? 0 : 600, transitionInterpolator: FLY };
    s.render();
  };

  return (
    <div className="map-wrap">
      <canvas
        ref={canvasRef}
        className="map-svg"
        role="img"
        aria-label="Globe: drag to turn it, scroll or pinch to zoom, click a country to open it. The 2D map works with a keyboard."
        onPointerLeave={() => latest.current.onHover(null)}
      />
      {props.markers && <Markers s={s} markers={props.markers} />}
      <div className="zoomctl" role="group" aria-label="Zoom">
        <button type="button" className="glass" onClick={() => zoomBy(1.6)} aria-label="Zoom in"><Plus size={16} /></button>
        <button type="button" className="glass" onClick={() => zoomBy(0.625)} aria-label="Zoom out"><Minus size={16} /></button>
        <button type="button" className="glass" onClick={reset} aria-label="Reset view"><Maximize2 size={14} /></button>
      </div>
    </div>
  );
}
