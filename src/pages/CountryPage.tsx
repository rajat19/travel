import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react';
import { findCountry, loadRegions, type RegionFile } from '@/lib/data';
import { useDarkMode, useTourismData, useVisaData } from '@/hooks';
import { BEST_LABEL, MONTHS, MONTH_PALETTE, PALETTES, VISA_LABEL, type VisaKind, bestMonths, flag } from '@/components/map/theme';
import { PassportSelect } from '@/components/map/CommandBar';
import { RadialYear } from '@/components/country/RadialYear';
import { daylightHours, formatHours } from '@/components/country/daylight';
import { MarkButtons } from '@/components/travel/MyMap';
import '@/components/country/country.css';

const APP_TITLE = 'Wanderer: when to go, and where your passport opens doors'; // index.html's <title>
const PASSPORT_KEY = 'passport';
const savedPassport = () => { try { return localStorage.getItem(PASSPORT_KEY) ?? ''; } catch { return ''; } };
const remember = (p: string) => {
  try { if (p) localStorage.setItem(PASSPORT_KEY, p); else localStorage.removeItem(PASSPORT_KEY); } catch { /* storage blocked: the URL still has it */ }
};
const opt = (v: number | undefined, f: (v: number) => string) => (v === undefined ? undefined : f(v));

/** /country/:iso. The canonical form is ISO3, lower-case, with the trailing slash of the static page (/country/jpn/). Other codes and names redirect there. */
const CountryPage = () => {
  const { iso = '' } = useParams();
  const { search } = useLocation();
  const [query, setQuery] = useSearchParams();
  const { tourismData, loading, error } = useTourismData(); // also loads the registry behind findCountry()
  const [dark, toggleDark] = useDarkMode();
  const pal = PALETTES[dark ? 'dark' : 'light'];

  const entry = loading ? undefined : findCountry(iso);
  const climate = tourismData.find((c) => c.code === entry?.iso2);
  const m = Math.min(12, Math.max(1, Math.trunc(Number(query.get('m'))) || new Date().getMonth() + 1));
  const month = MONTHS[m - 1];
  // The `p` param, else the last passport chosen here.
  const passportEntry = loading ? undefined : findCountry(query.get('p') || savedPassport());
  const passport = passportEntry?.passport ? passportEntry.iso3 : '';
  const visa = useVisaData(passport || undefined);

  const update = useCallback((patch: Record<string, string | number>) => setQuery((prev) => {
    const next = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, String(v));
      else next.delete(k);
    }
    return next;
  }, { replace: true }), [setQuery]);
  const setMonth = (next: number) => update({ m: next });
  // Remember the passport for the next visit; clearing it here forgets it.
  useEffect(() => { if (passport) remember(passport); }, [passport]);
  const setPassport = (p: string) => { if (!p) remember(''); update({ p }); };

  const [regions, setRegions] = useState<RegionFile | null>(null);
  const [regionsError, setRegionsError] = useState<string | null>(null);
  useEffect(() => {
    setRegions(null);
    setRegionsError(null);
    if (!entry?.regions) return;
    let cancelled = false;
    loadRegions(entry.iso3).then(
      (r) => { if (!cancelled) setRegions(r); },
      (e) => { if (!cancelled) setRegionsError(e.message); },
    );
    return () => { cancelled = true; };
  }, [entry?.iso3, entry?.regions]);

  // Scrapers read the static page's own tags; a browser uses the title, and Chrome's share sheet the canonical link.
  useEffect(() => {
    if (!entry) return;
    document.title = `${entry.name}: best time to visit, weather by month and visa · Wanderer`;
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
      ?? document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
    link.href = `${location.origin}${import.meta.env.BASE_URL}country/${entry.iso3.toLowerCase()}/`;
    return () => { document.title = APP_TITLE; link.remove(); }; // the map has neither
  }, [entry]);
  // The page takes the selected month's palette, like the map.
  useEffect(() => {
    const s = document.documentElement.style;
    ['--m-a', '--m-b', '--m-accent', '--m-ink'].forEach((k, j) => s.setProperty(k, MONTH_PALETTE[m - 1][j]));
  }, [m]);

  const passports = useMemo(() => visa.passports
    .map((iso3) => ({ iso3, iso2: findCountry(iso3)?.iso2, name: visa.iso3ToName[iso3] ?? iso3 }))
    .sort((a, b) => a.name.localeCompare(b.name)), [visa.passports, visa.iso3ToName]);

  if (entry && iso !== entry.iso3.toLowerCase()) return <Navigate replace to={`/country/${entry.iso3.toLowerCase()}/${search}`} />;

  const mapLink = `/?${new URLSearchParams({ ...(entry && { c: entry.iso3 }), m: String(m), ...(passport ? { p: passport } : {}) })}`;
  const bar = (
    <nav className="cp-bar glass" aria-label="Page controls">
      <Link to={mapLink} className="cp-back"><ArrowLeft size={16} /><span>Map</span></Link>
      <span className="brand">Wanderer</span>
      <label className="passport">
        <span>Passport</span>
        <PassportSelect id="passport" passport={passport} passports={passports} onPassport={setPassport} />
      </label>
      <button type="button" className="icon-btn" onClick={toggleDark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
        {dark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    </nav>
  );
  if (!entry || error) { // the registry can load while climate.json fails: say so, not "coming soon"
    return (
      <div className="cpage">
        {bar}
        <main className="cp-main">
          <p className="cp-status" role="status">
            {error ? `Couldn't load the country data: ${error}` : loading ? 'Loading…' : `We don't know a country called “${iso}”.`}
          </p>
        </main>
      </div>
    );
  }

  const d = climate?.monthlyData[month];
  const daylight = MONTHS.map((_, i) => daylightHours(entry.centroid[0], i + 1));
  const longest = daylight.indexOf(Math.max(...daylight)), shortest = daylight.indexOf(Math.min(...daylight));
  const visaKind: VisaKind | undefined = !passport ? undefined
    : passport === entry.iso3 ? 'home'
    : ((k) => (k && k in VISA_LABEL ? (k as VisaKind) : undefined))(visa.byPassport[passport]?.[entry.iso3]);
  const visaDays = visa.daysByPassport[passport]?.[entry.iso3];
  const passportName = visa.iso3ToName[passport];
  const stats = d ? [
    ['Comfort', opt(d.score, (v) => `${v}/100`)],
    ['Rainy days', opt(d.wetDays, (v) => `${v}`)],
    ['Sunshine', opt(d.sunshine, (v) => `${v} h a day`)],
    ['Humidity', opt(d.humidity, (v) => `${v}%`)],
    ['Sea', opt(d.seaTemp, (v) => `${v}°C`)],
    ['Storm risk', opt(d.stormRisk, (v) => `${Math.round(v * 100)}% of years`)],
    ['Daylight', formatHours(daylight[m - 1])],
  ].filter(([, v]) => v) : [];

  return (
    <div className="cpage">
      {bar}
      <main className="cp-main">
        <header className="cp-hero">
          <span className="flag" aria-hidden="true">{flag(entry.iso2)}</span>
          <div>
            <h1>{entry.name}</h1>
            <p className="sub">{climate ? <>Best months: <b>{bestMonths(climate)}</b></> : 'Climate data is coming soon.'}</p>
            <MarkButtons iso3={entry.iso3} name={entry.name} />
          </div>
        </header>

        <div className="cp-grid">
          <section className="cp-card glass cp-year">
            <p className="eyebrow">The year in {entry.name}</p>
            <div className="cp-year-body">
              <RadialYear c={climate} pal={pal} m={m} onMonth={setMonth} />
              <div className="cp-month">
                <div className="cp-month-nav">
                  <button type="button" className="icon-btn" onClick={() => setMonth(((m + 10) % 12) + 1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
                  <h2>{month}</h2>
                  <button type="button" className="icon-btn" onClick={() => setMonth((m % 12) + 1)} aria-label="Next month"><ChevronRight size={16} /></button>
                </div>
                {d ? (
                  <>
                    <p className="big"><span>{d.avgDayTemp}°</span><small>/ {d.avgNightTemp}° nights</small></p>
                    <p className="facts"><span>{d.rainfall} mm rain</span><span className={`badge best-${d.bestTime}`}>{BEST_LABEL[d.bestTime]}</span></p>
                    {d.description && <p className="desc">{d.description}</p>}
                    <dl className="cp-stats">{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                  </>
                ) : (
                  <p className="desc">{climate ? `No climate data for ${month} yet.` : `Climate data for ${entry.name} is coming soon.`}</p>
                )}
              </div>
            </div>
            <p className="mini-key">
              <i className="k-temp" />Night to day °C <i className="k-rain" />Rain <i className="k-best" />Best months · outer band: comfort score
            </p>
          </section>

          <section className="cp-card glass">
            <p className="eyebrow">Getting in</p>
            <div className="visa-line">
              {!passport ? (
                <label className="passport">
                  <span>Your passport, for entry rules</span>
                  <PassportSelect id="page-passport" passport="" passports={passports} onPassport={setPassport} />
                </label>
              ) : visaKind === 'home' ? (
                <span><b>Home turf.</b> This is your passport country.</span>
              ) : !visa.byPassport[passport] && !visa.passportError ? (
                <span>Loading visa data…</span>
              ) : (
                <>
                  <span className={`badge visa-${visaKind ?? 'na'}`}>{visaKind ? VISA_LABEL[visaKind] : 'No data'}</span>
                  {visaDays ? <span>up to {visaDays} days</span> : null}
                  <small>with a {flag(passportEntry?.iso2)} {passportName} passport</small>
                  {visa.passportError && <small className="lg-error">{visa.passportError}</small>}
                </>
              )}
            </div>
          </section>

          <section className="cp-card glass">
            <p className="eyebrow">Daylight</p>
            <div className="cp-daylight" role="img" aria-label={`Daylight from ${formatHours(daylight[shortest])} in ${MONTHS[shortest]} to ${formatHours(daylight[longest])} in ${MONTHS[longest]}`}>
              {daylight.map((h, i) => (
                <div key={i} className={i === m - 1 ? 'on' : undefined} title={`${MONTHS[i]}: ${formatHours(h)}`}>
                  <i style={{ height: `${Math.max(2, (h / 24) * 96)}px` }} />
                  <span>{MONTHS[i][0]}</span>
                </div>
              ))}
            </div>
            <p className="cp-note">
              Longest {formatHours(daylight[longest])} in {MONTHS[longest]}, shortest {formatHours(daylight[shortest])} in {MONTHS[shortest]}.
              Mid-month, at {Math.abs(entry.centroid[0]).toFixed(1)}°{entry.centroid[0] >= 0 ? 'N' : 'S'}.
            </p>
          </section>

          {/* Reserved for festivals and events (#10). */}
          <section className="cp-card glass cp-slot" data-slot="festivals">
            <p className="eyebrow">Festivals and events</p>
            <p className="cp-note">Coming soon: what's on in {entry.name}, month by month.</p>
          </section>
        </div>

        {entry.regions && (
          <section className="cp-card glass">
            <p className="eyebrow">Regions · rating and day temperature by month</p>
            {regionsError ? <p className="lg-error">{regionsError}</p> : !regions ? <p className="cp-note">Loading regions…</p> : (
              <div className="cp-scroll">
                <table className="cp-heat">
                  <thead>
                    <tr><th scope="col">Region</th>{MONTHS.map((k, i) => <th key={k} scope="col" className={i === m - 1 ? 'on' : undefined}><abbr title={k}>{k[0]}</abbr></th>)}</tr>
                  </thead>
                  <tbody>
                    {regions.map((r) => (
                      <tr key={r.code}>
                        <th scope="row" title={r.name}>{r.name}</th>
                        {MONTHS.map((k, i) => {
                          const rd = r.monthlyData[k];
                          return rd ? (
                            <td key={k} className={`best-${rd.bestTime}${i === m - 1 ? ' on' : ''}`} title={`${r.name} in ${k}: ${rd.avgDayTemp}° / ${rd.avgNightTemp}°, ${rd.rainfall} mm, ${BEST_LABEL[rd.bestTime]}`}>
                              {rd.avgDayTemp}
                            </td>
                          ) : <td key={k} />;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {climate && (
          <section className="cp-card glass">
            <p className="eyebrow">Month by month · 1991–2020 averages</p>
            <div className="cp-scroll">
              <table className="cp-table">
                <thead>
                  <tr><th scope="col">Month</th><th scope="col">Day</th><th scope="col">Night</th><th scope="col">Rain</th><th scope="col">Rainy days</th><th scope="col">Sun</th><th scope="col">Sea</th><th scope="col">Daylight</th><th scope="col">Rating</th></tr>
                </thead>
                <tbody>
                  {MONTHS.map((k, i) => {
                    const r = climate.monthlyData[k];
                    return (
                      <tr key={k} className={i === m - 1 ? 'on' : undefined}>
                        <th scope="row">{k}</th>
                        {r ? (
                          <>
                            <td>{r.avgDayTemp}°</td><td>{r.avgNightTemp}°</td><td>{r.rainfall} mm</td><td>{r.wetDays ?? '–'}</td>
                            <td>{opt(r.sunshine, (v) => `${v} h`) ?? '–'}</td><td>{opt(r.seaTemp, (v) => `${v}°`) ?? '–'}</td><td>{formatHours(daylight[i])}</td>
                            <td><span className={`badge best-${r.bestTime}`}>{BEST_LABEL[r.bestTime]}</span></td>
                          </>
                        ) : <td colSpan={8}>No data</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default CountryPage;
