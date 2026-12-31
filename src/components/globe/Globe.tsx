import React, { useEffect, useMemo, useRef } from 'react';
import { geoEqualEarth, geoGraticule10, geoOrthographic, geoPath, GeoContext } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, ZoomBehavior } from 'd3-zoom';
import 'd3-transition';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type { Feature } from 'geojson';
import type { WorldMapSVG } from '../WorldMapSVG';
import { angle, css, facing, lerp, night, Piece, pieces, rgba, subsolar, unit } from './maths';

type Props = React.ComponentProps<typeof WorldMapSVG>;
type LonLat = [number, number];

const SPHERE = { type: 'Sphere' } as const;
const GRATICULE = geoGraticule10();
const HOME: LonLat = [-45, -20]; // d3 rotation that centres 45°E 20°N, near where the 2D map centres
const TWEEN = 1200; // ms, the same 1.2 s the page palette takes between months
const SPIN = 0.004; // auto-rotate, degrees per ms: a turn every 90 s
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => (t >= 1 ? 1 : 0.5 - Math.cos(Math.PI * t) / 2);
const clampLat = (v: number) => Math.max(-90, Math.min(90, v));
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180; // the short way round

// Where the globe sits: clear of the command bar and legend, and of the drawer (right) or sheet (bottom) once a country is open.
const layout = (w: number, h: number, open: boolean) => {
  const mobile = w < 720;
  const top = mobile ? 70 : 84, bottom = mobile ? 150 : 24;
  const r = (Math.min(w - 32, h - top - bottom) / 2) * 0.92;
  if (!open) return { x: w / 2, y: (top + h - bottom) / 2, r };
  return mobile ? { x: w / 2, y: h * 0.22, r: Math.min(r, h * 0.18) } : { x: (w - 420) / 2, y: h / 2, r: Math.min(r, ((w - 420) / 2) * 0.9) };
};

// Area and centre the way the 2D map flies to a country. d3-geo is one module, so its spherical geoArea and
// geoCentroid would land in the main chunk; the 2D map's projection already ships there.
const flat = geoPath(geoEqualEarth());
const focusOf = (f: Feature) => geoEqualEarth().invert!(flat.centroid(f))!;

/** Canvas globe (#8): the same props as the 2D map, drawn with d3-geo's orthographic projection. */
export default function Globe({ places, fills, dimmed, selected, sunLat, onSelect, onHover, tipRef }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown>>();
  const projection = useMemo(() => geoOrthographic().clipAngle(90).precision(0), []); // dense data: no resampling needed
  // Everything the frame loop reads. Props land here through effects, so they never restart the loop.
  const s = useRef({
    w: 0, h: 0, at: { x: 0, y: 0, r: 0 }, want: { x: 0, y: 0, r: 0 }, k: 1, tx: 0, ty: 0,
    rot: HOME, goal: null as LonLat | null, vel: [0, 0], moved: 0, dragging: false, spin: !reduceMotion(),
    pieces: [] as Piece[][], paths: [] as Path2D[], from: [] as number[][], to: [] as number[][], c0: 0,
    dec: [sunLat, sunLat], d0: 0, dimmed: null as boolean[] | null, sel: [] as number[], hover: -1, dirty: true, projected: '',
  }).current;

  useEffect(() => { s.pieces = places.map((p) => pieces(p.feature)); s.projected = ''; s.dirty = true; }, [places, s]);
  useEffect(() => { s.dimmed = dimmed; s.dirty = true; }, [dimmed, s]);
  // Colours and the sun glide from what's on screen to the new month (or layer).
  useEffect(() => {
    const to = fills.map(rgba), t = ease((performance.now() - s.c0) / TWEEN);
    s.from = s.to.length === to.length && !reduceMotion() ? s.to.map((c, i) => lerp(s.from[i], c, t)) : to;
    s.to = to; s.c0 = performance.now(); s.dirty = true;
  }, [fills, s]);
  useEffect(() => {
    const now = performance.now(), [a, b] = s.dec;
    s.dec = [reduceMotion() ? sunLat : a + (b - a) * ease((now - s.d0) / TWEEN), sunLat]; s.d0 = now; s.dirty = true;
  }, [sunLat, s]);
  // Opening a country turns it to the front and moves the globe clear of the drawer.
  useEffect(() => {
    s.sel = places.flatMap((p, i) => (p.key === selected ? [i] : [])).sort((a, b) => flat.area(places[b].feature) - flat.area(places[a].feature));
    s.want = layout(s.w, s.h, s.sel.length > 0);
    if (s.sel.length) {
      const [lon, lat] = focusOf(places[s.sel[0]].feature);
      s.goal = [s.rot[0] + wrap(-lon - s.rot[0]), -lat];
      s.spin = false; s.vel = [0, 0];
    }
    s.dirty = true;
  }, [places, selected, s]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect, dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = w * dpr; canvas.height = h * dpr;
      const first = !s.w;
      s.w = w; s.h = h; s.want = layout(w, h, s.sel.length > 0);
      if (first) s.at = s.want;
      s.dirty = true;
    });
    ro.observe(wrapRef.current!);
    return () => ro.disconnect();
  }, [s]);

  useEffect(() => {
    const canvas = canvasRef.current!, ctx = canvas.getContext('2d')!, path = geoPath(projection, ctx), root = document.documentElement;
    // d3-zoom gives wheel, pinch and drag on mouse and touch. A drag turns the globe; a wheel, pinch or button only scales it.
    const z = zoom<HTMLCanvasElement, unknown>().scaleExtent([0.6, 8])
      .on('start', (e) => { if (e.sourceEvent) { s.dragging = true; s.spin = false; s.goal = null; s.vel = [0, 0]; } })
      .on('zoom', (e) => {
        const { x, y, k } = e.transform;
        if (e.sourceEvent && k === s.k) {
          const deg = 180 / Math.PI / (s.at.r * k), now = performance.now(), dt = Math.max(8, now - s.moved);
          const d: LonLat = [(x - s.tx) * deg, (s.ty - y) * deg];
          s.rot = [s.rot[0] + d[0], clampLat(s.rot[1] + d[1])];
          s.vel = [d[0] / dt, d[1] / dt]; s.moved = now;
        }
        s.k = k; s.tx = x; s.ty = y; s.dirty = true;
      })
      .on('end', () => { s.dragging = false; if (reduceMotion() || performance.now() - s.moved > 80) s.vel = [0, 0]; });
    zoomRef.current = z;
    select(canvas).call(z);

    // Reading styles forces a style recalc, so the theme's colours are read a few times a second, not every frame.
    let look: Record<string, string> = {}, looked = -Infinity;
    const draw = (now: number) => {
      if (now - looked > 250) {
        const style = getComputedStyle(root);
        look = Object.fromEntries(['--s-ink', '--s-accent', '--sphere', '--sphere-line', '--country-line'].map((k) => [k, style.getPropertyValue(k).trim()]));
        look.font = `600 11px ${style.fontFamily}`;
        looked = now;
      }
      const v = (k: string) => look[k], dark = root.classList.contains('dark'), ink = v('--s-ink'), accent = v('--s-accent');
      const { x, y } = s.at, r = s.at.r * s.k, tc = ease((now - s.c0) / TWEEN);
      const dec = s.dec[0] + (s.dec[1] - s.dec[0]) * ease((now - s.d0) / TWEEN);
      projection.translate([x, y]).scale(r).rotate(s.rot);
      ctx.setTransform(canvas.width / (s.w || 1), 0, 0, canvas.height / (s.h || 1), 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);
      if (dark) {
        const g = ctx.createRadialGradient(x, y, r * 0.98, x, y, r * 1.12);
        g.addColorStop(0, 'rgba(58,140,255,.4)'); g.addColorStop(1, 'rgba(58,140,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.beginPath(); path(SPHERE); ctx.fillStyle = v('--sphere'); ctx.fill();
      ctx.beginPath(); path(GRATICULE); ctx.globalAlpha = dark ? 0.2 : 0.7; ctx.strokeStyle = v('--sphere-line'); ctx.lineWidth = 0.5; ctx.stroke();
      ctx.lineWidth = 0.6; ctx.strokeStyle = v('--country-line');
      // Projecting is most of a frame's cost, so the paths are rebuilt only when the globe moves: a still globe playing the
      // year only refills. Polygons wholly behind the globe are skipped, and so are islands of a pixel or two until zoomed in.
      // The paths are kept for picking too: a click tests the shapes exactly as drawn.
      const key = `${s.rot}|${x}|${y}|${r}`;
      if (key !== s.projected) {
        const view = unit([-s.rot[0], -s.rot[1]]), specks = r > 600;
        s.paths = s.pieces.map((polys) => {
          const p = new Path2D(), coordinates = polys.filter((q) => (specks || !q.speck) && facing(q, view)).map((q) => q.coordinates);
          if (coordinates.length) path.context(p as Path2D & GeoContext)({ type: 'MultiPolygon', coordinates }); // d3 only calls moveTo, lineTo, closePath and arc
          return p;
        });
        path.context(ctx);
        s.projected = key;
      }
      s.paths.forEach((p, i) => {
        ctx.globalAlpha = s.dimmed?.[i] ? 0.12 : 1;
        ctx.fillStyle = css(lerp(s.from[i], s.to[i], tc)); ctx.fill(p); ctx.stroke(p);
      });
      ctx.globalAlpha = 1;
      // Night in two steps, the sun 0° and 6° (the end of civil twilight) below the horizon, so dusk has a soft edge.
      const sun = subsolar(dec, -s.rot[0]);
      ctx.fillStyle = dark ? 'rgba(0,2,10,.4)' : 'rgba(20,30,60,.16)';
      for (const deeper of [0, 6]) { ctx.beginPath(); path(night(sun, deeper)); ctx.fill(); }
      // Sun overhead, as on the 2D map.
      ctx.beginPath(); path({ type: 'LineString', coordinates: Array.from({ length: 121 }, (_, i) => [-180 + i * 3, dec]) });
      ctx.setLineDash([2, 5]); ctx.lineCap = 'round'; ctx.strokeStyle = accent; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
      const label: LonLat = [-s.rot[0] - 35, dec];
      if (angle(label, [-s.rot[0], -s.rot[1]]) < 75) {
        const [lx, ly] = projection(label)!;
        ctx.font = look.font; ctx.fillStyle = accent;
        ctx.fillText(`☀ Sun overhead · ${Math.abs(dec).toFixed(0)}°${dec >= 0 ? 'N' : 'S'}`, lx, ly - 6);
      }
      ctx.lineWidth = 2.4; ctx.strokeStyle = dark ? '#fff' : ink;
      for (const i of s.sel) ctx.stroke(s.paths[i]);
      if (s.paths[s.hover]) { ctx.lineWidth = 1.4; ctx.strokeStyle = ink; ctx.stroke(s.paths[s.hover]); }
      ctx.beginPath(); path(SPHERE); ctx.lineWidth = 1.2; ctx.strokeStyle = v('--sphere-line'); ctx.stroke();
    };

    // One loop eases everything (inertia, fly-to, layout, spin, tweens) and draws only when something moved.
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!s.w) return; // no size yet: the layout would be for a 0×0 canvas
      const dt = Math.min(64, now - last), f = reduceMotion() ? 1 : 1 - Math.exp(-dt / 150);
      last = now;
      const toward = (a: number, b: number) => (Math.abs(b - a) < 0.02 ? b : a + (b - a) * f);
      let busy = now - s.c0 < TWEEN || now - s.d0 < TWEEN;
      if (!s.dragging) {
        if (Math.abs(s.vel[0]) + Math.abs(s.vel[1]) > 0.002) {
          s.rot = [s.rot[0] + s.vel[0] * dt, clampLat(s.rot[1] + s.vel[1] * dt)];
          s.vel = s.vel.map((v) => v * 0.995 ** dt); busy = true;
        } else if (s.goal) {
          s.rot = [toward(s.rot[0], s.goal[0]), toward(s.rot[1], s.goal[1])];
          if (s.rot[0] === s.goal[0] && s.rot[1] === s.goal[1]) s.goal = null;
          busy = true;
        } else if (s.spin) { s.rot = [s.rot[0] + SPIN * dt, s.rot[1]]; busy = true; }
      }
      const at = { x: toward(s.at.x, s.want.x), y: toward(s.at.y, s.want.y), r: toward(s.at.r, s.want.r) };
      if (at.x !== s.at.x || at.y !== s.at.y || at.r !== s.at.r) { s.at = at; busy = true; }
      if (!busy && !s.dirty) return;
      s.dirty = false;
      draw(now);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); select(canvas).interrupt().on('.zoom', null); };
  }, [projection, s]);

  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, b = c.getBoundingClientRect(), ctx = c.getContext('2d')!;
    const x = ((e.clientX - b.left) * c.width) / b.width, y = ((e.clientY - b.top) * c.height) / b.height; // device pixels
    return s.paths.findIndex((p) => ctx.isPointInPath(p, x, y));
  };
  const zoomBy = (k: number) => select(canvasRef.current!).transition().duration(reduceMotion() ? 0 : 300).call(zoomRef.current!.scaleBy, k);
  const reset = () => {
    s.goal = [s.rot[0] + wrap(HOME[0] - s.rot[0]), HOME[1]];
    select(canvasRef.current!).transition().duration(reduceMotion() ? 0 : 300).call(zoomRef.current!.transform, zoomIdentity);
  };

  return (
    <div ref={wrapRef} className="map-wrap">
      <canvas
        ref={canvasRef}
        className="map-svg"
        role="img"
        aria-label="Globe: drag to turn it, scroll or pinch to zoom, click a country to open it. The 2D map works with a keyboard."
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || e.buttons) return;
          if (tipRef.current) tipRef.current.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
          const i = pick(e);
          if (i === s.hover) return;
          s.hover = i; s.dirty = true;
          e.currentTarget.style.cursor = i < 0 ? '' : 'pointer';
          onHover(i < 0 ? null : i);
        }}
        onPointerLeave={() => { s.hover = -1; s.dirty = true; onHover(null); }}
        onClick={(e) => {
          const i = pick(e);
          // e.detail counts clicks: a double-click's second click would close the drawer the first one opened.
          if (i >= 0 && e.detail < 2) onSelect(places[i].key === selected ? '' : places[i].key);
        }}
      />
      <div className="zoomctl" role="group" aria-label="Zoom">
        <button type="button" className="glass" onClick={() => zoomBy(1.6)} aria-label="Zoom in"><Plus size={16} /></button>
        <button type="button" className="glass" onClick={() => zoomBy(0.625)} aria-label="Zoom out"><Minus size={16} /></button>
        <button type="button" className="glass" onClick={reset} aria-label="Reset view"><Maximize2 size={14} /></button>
      </div>
    </div>
  );
}
