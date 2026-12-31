import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { findCountry } from '@/lib';
import { DEFAULT_FINDER, Finder, findPicks, readFinder, together, writeFinder } from '@/lib/finder';
import { useDarkMode, useTourismData, useVisaData, useWorldData } from '@/hooks';
import { usePassportPower } from '@/hooks/usePassportPower';
import { usePhenomena } from '@/hooks/usePhenomena';
import { isOn, monthsOn, type Phenomenon } from '@/lib/phenomena';
import { useTravel } from '@/hooks/useTravel';
import { markOf } from '@/lib/travel';
import { intersect } from '@/lib/passport';
import { WorldMapSVG } from './WorldMapSVG';
import { CommandBar, CountryDrawer, MapLegend, YearDial } from './map';
import { FinderPanel } from './finder/FinderPanel';
import { PassportPanel, RankChip } from './map/PassportPower';
import { HappeningHere, PhenomenaMarkers, PhenomenaPanel } from './phenomena/Phenomena';
import { MyMapLayer, MyMapLegend } from './travel/MyMap';
import { MINE } from './travel/poster';
import {
  LAYERS, Layer, MONTHS, MONTH_PALETTE, PALETTES, Place, Value, VisaKind, VISA_LABEL, colourOf, flag, formatValue, sunLat,
} from './map/theme';

type Match = ((v: Value) => boolean) | null;
// The WebGL globe (#8, deck.gl) loads on demand behind ?view=globe. Without WebGL2, or if its chunk fails to load, the 2D map stands in.
const Globe = lazy<typeof WorldMapSVG>(() => import('./globe/Globe').catch(() => ({ default: WorldMapSVG })));
let webgl2: boolean | undefined;
const hasWebGL2 = () => (webgl2 ??= !!document.createElement('canvas').getContext?.('webgl2'));
const focusPassport = () => {
  const el = document.getElementById('passport') as (HTMLSelectElement & { showPicker?: () => void }) | null;
  el?.focus();
  try { el?.showPicker?.(); } catch { /* not supported, or not from a user gesture */ }
};

export const TourismDashboard: React.FC = () => {
  // URL state, e.g. ?layer=best&m=3&p=IND&c=JPN, so every view is a shareable link.
  const [urlQuery, setQuery] = useSearchParams();
  const navType = useNavigationType();
  // Back from an open drawer lands on the entry from before it opened. Keep showing the month, layer and passport
  // picked since, so that stale entry never renders (it would stop playback or flash the old month); the effect below writes them back.
  const lastOpen = useRef<URLSearchParams | null>(null);
  const query = useMemo(() => {
    if (navType !== 'POP' || !lastOpen.current || urlQuery.get('c')) return urlQuery;
    const kept = new URLSearchParams(lastOpen.current);
    kept.delete('c');
    return kept;
  }, [urlQuery, navType]);
  // Only known values get through: `?layer=constructor`, `?m=2.5` or `?p=ind` must not break the view.
  const layer = (Object.keys(LAYERS) as Layer[]).find((k) => k === query.get('layer')) ?? 'best';
  const m = Math.min(12, Math.max(1, Math.trunc(Number(query.get('m'))) || new Date().getMonth() + 1));
  // Codes and names resolve through the registry (sync once it has loaded), so `ind`, `IND` and `India` all work.
  const passportQuery = findCountry(query.get('p') ?? '');
  const passport = passportQuery?.passport ? passportQuery.iso3 : '';
  // A second passport to compare (#7); ignored without a first one, or when it's the same.
  const passport2Query = findCountry(query.get('p2') ?? '');
  const passport2 = passport && passport2Query?.passport && passport2Query.iso3 !== passport ? passport2Query.iso3 : '';
  const selected = findCountry(query.get('c') ?? '')?.iso3 ?? query.get('c') ?? '';
  const globe = query.get('view') === 'globe' && hasWebGL2();
  const update = useCallback((patch: Record<string, string | number>, push = false) => setQuery((prev) => {
    const next = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, String(v));
      else next.delete(k);
    }
    return next;
  }, { replace: !push }), [setQuery]);
  // Where-to-go finder (#5): its state is the f-prefixed params, so a finder view is a shareable link too.
  const finder = useMemo(() => readFinder(query), [query]);
  const finderMonths = useMemo(() => (finder?.months.length ? finder.months : [m]), [finder, m]);
  const setFinder = useCallback((f: Finder | null) => update(writeFinder(f)), [update]);

  // Opening a country pushes a history entry, so Back (or a phone's back gesture) closes the drawer instead of leaving the site.
  // Closing steps back over that entry, once: a second close before Back lands must not step back again.
  const navigate = useNavigate();
  const drawerEntry = useRef<'pushed' | 'closing' | null>(null);
  const select = useCallback((c: string, also: Record<string, string | number> = {}) => {
    if (!c && drawerEntry.current) {
      if (drawerEntry.current === 'pushed') navigate(-1);
      drawerEntry.current = 'closing';
      return;
    }
    if (c && !selected) drawerEntry.current = 'pushed';
    update({ ...also, c }, !!c && !selected);
  }, [selected, navigate, update]);
  useEffect(() => {
    if (urlQuery.get('c')) lastOpen.current = urlQuery;
    else {
      drawerEntry.current = null;
      if (navType !== 'POP') lastOpen.current = null; // the kept params are in the URL now
    }
    if (query !== urlQuery) setQuery(query, { replace: true });
  }, [urlQuery, query, navType, setQuery]);

  const { worldData, loading: worldLoading, error: worldError } = useWorldData();
  const { tourismData, loading: climateLoading, error: climateError } = useTourismData();
  const visa = useVisaData(passport || undefined);
  const visa2 = useVisaData(passport2 || undefined);
  const power = usePassportPower();
  const travel = useTravel();
  const [dark, toggleDark] = useDarkMode();
  const pal = PALETTES[dark ? 'dark' : 'light'];
  const month = MONTHS[m - 1];
  // Seasonal phenomena (#10): ?ph=1 shows this month's on the map; ?ph=<id> also picks one, whose months band the year dial.
  const ph = query.get('ph') ?? '';
  const phenomena = usePhenomena();
  const picked = phenomena?.find((p) => p.id === ph);
  // My map swaps the legend (and its toggle) for its own, so the markers and the dial band sit that layer out.
  const phShown = !!ph && layer !== 'mine';
  const phOnMap = useMemo(() => (phShown && phenomena ? phenomena.filter((p) => isOn(p, m) || p === picked) : []), [phShown, phenomena, m, picked]);
  const pickPh = (id: string) => update({ ph: id && id !== ph ? id : '1' });
  const pickHere = (p: Phenomenon) => update({ ph: p.id === ph ? '1' : p.id, ...(!isOn(p, m) && { m: p.peak ?? p.start }) });

  const passports = useMemo(() => visa.passports
    .map((iso3) => ({ iso3, iso2: findCountry(iso3)?.iso2, name: visa.iso3ToName[iso3] ?? iso3 }))
    .sort((a, b) => a.name.localeCompare(b.name)), [visa.passports, visa.iso3ToName]);
  const passportEntry = passports.find((p) => p.iso3 === passport);
  const passportLabel = passportEntry ? `${flag(passportEntry.iso2)} ${passportEntry.name}` : '';
  const passport2Entry = passports.find((p) => p.iso3 === passport2);
  const visaMap = visa.byPassport[passport];
  const visaMap2 = visa2.byPassport[passport2];
  const visaDays = visa.daysByPassport[passport];
  const visaLoading = !!passport && !visaMap && !visa.passportError; // don't show "No data" while the file loads
  const visaDays2 = visa2.daysByPassport[passport2];
  // The finder's visa filter: with a second passport, what both get (the same combined access the map shows).
  const visaFile = useMemo(() => {
    const one = visaMap && { passport, requirements: visaMap, days: visaDays ?? {} };
    return one && visaMap2 ? together(one, { passport: passport2, requirements: visaMap2, days: visaDays2 ?? {} }) : one;
  }, [passport, visaMap, visaDays, passport2, visaMap2, visaDays2]);
  const picks = useMemo(() => (finder ? findPicks(tourismData, finder, finderMonths, visaFile) : []), [tourismData, finder, finderMonths, visaFile]);
  const visa2Loading = !!passport2 && !visaMap2 && !visa2.passportError;
  // Comparing: the map shows, per destination, the weaker of the two passports.
  const both = useMemo(() => (visaMap && visaMap2
    ? intersect({ passport, requirements: visaMap }, { passport: passport2, requirements: visaMap2 })
    : null), [passport, passport2, visaMap, visaMap2]);

  // Join each map shape to the registry and its climate (registry lookups work once the climate has loaded).
  const places = useMemo<Place[]>(() => {
    if (!worldData || !tourismData.length) return [];
    const climate = new Map(tourismData.map((c) => [c.code, c]));
    return worldData.features.filter((f) => f.properties?.name !== 'Antarctica').map((f) => {
      const e = findCountry(f.id) ?? findCountry(f.properties?.name);
      return { key: e?.iso3 ?? String(f.properties?.name), iso2: e?.iso2, iso3: e?.iso3, name: e?.name ?? String(f.properties?.name), climate: e && climate.get(e.iso2), feature: f as Place['feature'] };
    });
  }, [worldData, tourismData]);

  const visaOf = useCallback((p?: Place): VisaKind | undefined => {
    if (!passport || !p?.iso3) return undefined;
    if (p.iso3 === passport) return 'home';
    const k = visaMap?.[p.iso3];
    return k && k in VISA_LABEL ? (k as VisaKind) : undefined; // 'n/a' and 'other' read as no data
  }, [passport, visaMap]);
  const valueOf = useCallback((p: Place): Value => {
    if (layer === 'mine') return markOf(travel, p.iso3);
    if (layer === 'visa') return both ? (both[p.iso3 ?? ''] as VisaKind | undefined) : visaOf(p);
    const d = p.climate?.monthlyData[month];
    if (!d) return undefined;
    return layer === 'temp' ? d.avgDayTemp : layer === 'rain' ? d.rainfall : d.bestTime;
  }, [layer, month, visaOf, both, travel]);

  const values = useMemo(() => places.map(valueOf), [places, valueOf]);
  const fills = useMemo(() => values.map((v) => colourOf(v, layer, pal)), [values, layer, pal]);
  // The globe can't paint SVG patterns, so My map's foil and hatching become flat colours there (its scratch-off stays 2D).
  const globeFills = useMemo(() => {
    const c = MINE[dark ? 'dark' : 'light'];
    return layer === 'mine' ? values.map((v) => (v === 'visited' ? c.visited : v === 'wishlist' ? c.wish : c.foil[1])) : fills;
  }, [layer, values, fills, dark]);
  // Count countries, not shapes: Australia's Ashmore and Cartier shares its key.
  const counts = useMemo(() => {
    const out = new Map<Value, number>();
    const seen = new Set<string>();
    values.forEach((v, i) => {
      if (v === undefined || seen.has(places[i].key)) return;
      seen.add(places[i].key);
      out.set(v, (out.get(v) ?? 0) + 1);
    });
    return out;
  }, [values, places]);
  const [spotlight, setSpotlight] = useState<Match>(null);
  const fit = useMemo(() => finder && new Set(picks.map((p) => p.iso3)), [finder, picks]);
  const dimmed = useMemo(() => (spotlight || fit
    ? values.map((v, i) => (spotlight && !spotlight(v)) || (fit && !fit.has(places[i].key)))
    : null), [spotlight, fit, values, places]);

  const [hover, setHover] = useState<number | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const hovered = hover === null ? undefined : places[hover];

  // Play: advance a month every 1.4 s. Visa and My map have no month, so playing switches to best time.
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => update({ m: (m % 12) + 1 }), 1400);
    return () => clearTimeout(t);
  }, [playing, m, update]);
  const monthless = layer === 'visa' || layer === 'mine';
  const togglePlay = () => { if (!playing && monthless) update({ layer: 'best' }); setPlaying(!playing); };
  // A layer switch clears the legend spotlight (its legend item may be gone) and stops play on the month-less layers.
  useEffect(() => {
    setSpotlight(null);
    if (monthless) setPlaying(false);
  }, [layer, monthless]);
  const setMonth = (next: number) => { setPlaying(false); update({ m: next }); };

  // The whole page takes the month's palette (index.css derives the dark variant).
  // The first month applies at once; without this the page fades in from the stylesheet's January.
  const painted = useRef(false);
  useEffect(() => {
    const root = document.documentElement;
    if (!painted.current) root.style.transition = 'none';
    ['--m-a', '--m-b', '--m-accent', '--m-ink'].forEach((k, j) => root.style.setProperty(k, MONTH_PALETTE[m - 1][j]));
    if (!painted.current) {
      getComputedStyle(root).getPropertyValue('--s-a'); // flush styles while transitions are off
      root.style.transition = '';
      painted.current = true;
    }
  }, [m]);

  // Keyboard: 1–5 layers, ←/→ months, F the finder, Esc closes the drawer, then the finder.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.('input, select, textarea, [role=slider]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { if (selected) select(''); else if (finder) setFinder(null); }
      if (e.key === 'f' || e.key === 'F') setFinder(finder ? null : DEFAULT_FINDER);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { setPlaying(false); update({ m: ((m - 1 + (e.key === 'ArrowRight' ? 1 : 11)) % 12) + 1 }); }
      const l = (Object.keys(LAYERS) as Layer[])[Number(e.key) - 1];
      if (l) update({ layer: l });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [m, update, select, selected, finder, setFinder]);

  const place = places.find((p) => p.key === selected);
  // A ?c= that matches no country on the map opens nothing. Drop it, so the next country opened gets its own history entry.
  useEffect(() => {
    if (places.length && selected && !place) update({ c: '' });
  }, [places.length, selected, place, update]);
  const bestCount = useMemo(() => MONTHS.map((k) => tourismData.filter((c) => c.monthlyData[k]?.bestTime === 'best').length), [tourismData]);
  const dial = useMemo(() => {
    const c = place?.climate;
    if (c) {
      return {
        caption: `${place.name}'s year`,
        bars: MONTHS.map((k) => {
          const d = c.monthlyData[k];
          return d ? { len: (d.avgDayTemp + 10) / 50, fill: pal.best[d.bestTime] } : { len: 0, fill: pal.none };
        }),
      };
    }
    const lo = Math.min(...bestCount), hi = Math.max(...bestCount);
    return {
      caption: `${bestCount[m - 1]} at their best`,
      bars: bestCount.map((n, j) => ({
        len: 0.12 + ((n - lo) / (hi - lo || 1)) * 0.88,
        fill: j === m - 1 ? 'var(--s-accent)' : 'color-mix(in srgb, var(--s-ink) 25%, transparent)',
      })),
    };
  }, [place, bestCount, m, pal]);

  const error = worldError || climateError || (layer === 'visa' && visa.error);
  const loading = !places.length && !error && (worldLoading || climateLoading);

  // Seasonal phenomena (#10), on the 2D map or the globe: either passes its own projection.
  const markers: React.ComponentProps<typeof WorldMapSVG>['markers'] = phShown
    ? (project) => <PhenomenaMarkers list={phOnMap} m={m} picked={ph} project={project} onPick={pickPh} />
    : undefined;

  return (
    <div className={place || finder ? 'seasons drawer-open' : 'seasons'}>
      <div className="watermark" aria-hidden="true">{month}</div>
      <CommandBar
        layer={layer} onLayer={(l) => update({ layer: l })}
        passport={passport} passports={passports} onPassport={(p) => update({ p })}
        dark={dark} onToggleDark={toggleDark} globe={globe} onGlobe={() => update({ view: globe ? '' : 'globe' })}
        finderOpen={!!finder} onFinder={() => setFinder(finder ? null : DEFAULT_FINDER)}
      >
        <RankChip passport={passport} power={power} />
      </CommandBar>
      {layer === 'mine' ? <MyMapLegend places={places} dark={dark} /> : <MapLegend
        layer={layer} month={month} pal={pal} counts={counts} climateCount={tourismData.length}
        passportLabel={passport2Entry ? `${passportLabel} + ${flag(passport2Entry.iso2)} ${passport2Entry.name}` : passportLabel}
        passportError={visa.passportError ?? visa2.passportError} visaLoading={visaLoading || visa2Loading} playing={playing} hoverValue={hover === null ? undefined : values[hover]}
        onSpotlight={(fn) => setSpotlight(() => fn)} onPickPassport={focusPassport}
      >
        {layer === 'visa' && power && visaMap && (
          <PassportPanel power={power} passport={passport} requirements={visaMap} passports={passports}
            passport2={passport2} onPassport2={(p2) => update({ p2 })} both={both} />
        )}
        <PhenomenaPanel on={!!ph} list={phenomena} m={m} picked={picked} onToggle={() => update({ ph: ph ? '' : '1' })} onPick={pickPh} />
      </MapLegend>}
      <YearDial m={m} onMonth={setMonth} playing={playing} onTogglePlay={togglePlay} bars={dial.bars} caption={dial.caption}
        band={phShown && picked ? { months: monthsOn(picked), peak: picked.peak, className: `ph-${picked.kind}` } : undefined} />
      <FinderPanel
        finder={finder} visible={!!finder && !place} months={finderMonths} m={m} picks={picks} countries={tourismData}
        passport={passport} passports={passports} onPassport={(p) => update({ p })}
        visaStatus={visaLoading || visa2Loading ? 'Loading visa data…'
          : visa.passportError ? `Couldn't load this passport's visa data (${visa.passportError}), so visa isn't filtered.`
          : visa2.passportError ? `Couldn't load the second passport's visa data (${visa2.passportError}), so only yours is used.`
          : passport2Entry ? `Travelling with ${passport2Entry.name}: each place uses the weaker of the two passports, as on the map.` : ''}
        onChange={setFinder} onClose={() => setFinder(null)} onPick={(c, month) => { setPlaying(false); select(c, { m: month }); }}
      />
      <CountryDrawer
        place={place} m={m} pal={pal} passportLabel={passportLabel}
        visa={visaOf(place)} visaLoading={visaLoading}
        visaDays={place?.iso3 ? visaDays?.[place.iso3] : undefined}
        onClose={() => select('')} onMonth={setMonth} passports={passports} onPassport={(p) => update({ p })}
        extra={(p) => <HappeningHere iso3={p.iso3} m={m} list={phenomena} picked={ph} onPick={pickHere} />}
      />
      {globe ? (
        <Suspense fallback={null}>
          <Globe places={places} fills={globeFills} dimmed={dimmed} selected={selected} sunLat={sunLat(m)} onSelect={select} onHover={setHover} tipRef={tipRef} markers={markers} />
        </Suspense>
      ) : (
        <WorldMapSVG
          places={places} fills={fills} dimmed={dimmed} selected={selected} sunLat={sunLat(m)}
          onSelect={select} onHover={setHover} tipRef={tipRef}
          overlay={layer === 'mine' ? (path) => <MyMapLayer places={places} path={path} dark={dark} /> : undefined}
          markers={markers}
        />
      )}
      <div ref={tipRef} className={`map-tip glass${hovered ? ' on' : ''}`} role="tooltip">
        {hovered && <><b>{flag(hovered.iso2)} {hovered.name}</b><span>{formatValue(values[hover!], layer)}</span></>}
      </div>
      {(loading || error) && (
        <div className="map-status" role="status">{error ? `Couldn't load the map data: ${error}` : 'Loading the world…'}</div>
      )}
    </div>
  );
};
