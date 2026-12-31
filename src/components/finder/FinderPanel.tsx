import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { CountryData } from '@/types';
import { CONTINENTS, Continent, Finder, Pick, RANKING, VISA_OK, findTwins, whyLine } from '@/lib/finder';
import { MONTHS, VISA_LABEL, flag } from '../map/theme';
import { PassportOption, PassportSelect } from '../map/CommandBar';
import { FinderSearch } from './FinderSearch';
import './finder.css';

interface Props {
  finder: Finder | null; // null = closed
  visible: boolean; // false while the country drawer covers this slot
  months: number[]; // the finder's months, or the dial month when it follows the dial
  m: number; // the dial month
  picks: Pick[];
  countries: CountryData[];
  passport: string;
  passports: PassportOption[];
  visaStatus: string; // a note on the visa data: loading, failed, or two passports combined; '' when none
  onChange: (f: Finder) => void;
  onSearch: (f: Finder, passport?: string) => void; // one URL write for the filters and the passport
  onClose: () => void;
  onPassport: (iso3: string) => void;
  onPick: (iso3: string, month: number) => void;
}

const SHOWN = 10;
const RAIN = { mm: { max: 300, step: 10 }, days: { max: 31, step: 1 } }; // the top of each slider means "any"
const STAY = [0, 7, 14, 30, 60, 90, 180];
const iso3Of = (c: CountryData) => c.alternativeCodes?.alpha3 ?? c.code;
const short = (m: number) => MONTHS[m - 1].slice(0, 3);

export const FinderPanel: React.FC<Props> = ({ finder, visible, months, m, picks, countries, passport, passports, visaStatus, onChange, onSearch, onClose, onPassport, onPick }) => {
  const [tall, setTall] = useState(false);
  // Keep the last state rendered while the panel slides out.
  const last = useRef(finder);
  if (finder) last.current = finder;
  const f = last.current;
  // Focus the heading on open and return it to the opener on close (not when the drawer hands the slot back).
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const open = !!finder;
  useEffect(() => {
    if (open) {
      opener.current = document.activeElement as HTMLElement | null;
      heading.current?.focus({ preventScroll: true });
    } else if (opener.current) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [open]);

  const tw = f?.twin;
  const twins = useMemo(() => (tw ? findTwins(countries, tw.country, tw.from, tw.to) : []), [countries, tw?.country, tw?.from, tw?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const twinSrc = tw && countries.find((c) => iso3Of(c) === tw.country);
  const twinSrcMonth = twinSrc?.monthlyData[MONTHS[tw.from - 1]];
  if (!f) return <aside className="finder-panel glass" aria-hidden="true" />;

  const set = (patch: Partial<Finder>) => onChange({ ...f, ...patch });
  const toggleMonth = (n: number) => {
    const base = f.months.length ? f.months : [m];
    set({ months: base.includes(n) ? base.filter((x) => x !== n) : [...base, n].sort((a, b) => a - b) });
  };
  const rain = RAIN[f.rainUnit];
  const rainText = f.rainMax === null ? 'any' : `${f.rainMax}${f.rainUnit === 'mm' ? ' mm' : ' days'}`;
  const setTwin = (patch: Partial<NonNullable<Finder['twin']>>) => set({ twin: { country: '', from: m, to: months[0], ...tw, ...patch } });

  return (
    <aside className={`finder-panel glass${visible ? ' open' : ''}${tall ? ' tall' : ''}`} aria-label="Where should I go?" aria-hidden={!visible}>
      <button type="button" className="grip" onClick={() => setTall(!tall)} aria-label={tall ? 'Collapse' : 'Expand'} />
      <div className="f-body">
        <header>
          <h2 ref={heading} tabIndex={-1}>Where should I go?</h2>
          <button type="button" className="f-close" onClick={onClose} aria-label="Close the finder"><X size={20} /></button>
        </header>
        <FinderSearch onSearch={(r) => onSearch({ ...r.finder, twin: f.twin }, r.passport)} />

        <section>
          <p className="eyebrow" id="f-when">When</p>
          <div className="f-months" role="group" aria-labelledby="f-when">
            {MONTHS.map((k, i) => (
              <button key={k} type="button" aria-pressed={months.includes(i + 1)} aria-label={k} title={k} onClick={() => toggleMonth(i + 1)}>{k[0]}</button>
            ))}
          </div>
          <p className="f-hint">{f.months.length ? `${months.map(short).join(', ')}: each pick shows its best month.` : `${MONTHS[m - 1]}, following the year dial. Tap more months to widen.`}</p>
        </section>

        <section>
          <p className="eyebrow">Weather</p>
          <div className="f-grid">
          <label className="f-row">
            <span>Days from <b>{f.tempMin}°C</b></span>
            <input type="range" min={-10} max={40} value={f.tempMin} onChange={(e) => { const v = Number(e.target.value); set({ tempMin: v, tempMax: Math.max(v, f.tempMax) }); }} />
          </label>
          <label className="f-row">
            <span>to <b>{f.tempMax}°C</b></span>
            <input type="range" min={-10} max={40} value={f.tempMax} onChange={(e) => { const v = Number(e.target.value); set({ tempMax: v, tempMin: Math.min(v, f.tempMin) }); }} />
          </label>
          <div className="f-row">
            <span className="f-split">
              <label htmlFor="f-rain">Rain ≤ <b>{rainText}</b></label>
              <span className="f-unit" role="group" aria-label="Measure rain in">
                <button type="button" aria-pressed={f.rainUnit === 'mm'} onClick={() => set({ rainUnit: 'mm', rainMax: null })}>mm</button>
                <button type="button" aria-pressed={f.rainUnit === 'days'} aria-label="rainy days" onClick={() => set({ rainUnit: 'days', rainMax: null })}>days</button>
              </span>
            </span>
            <input id="f-rain" type="range" min={0} max={rain.max} step={rain.step} value={f.rainMax ?? rain.max}
              aria-valuetext={rainText} onChange={(e) => { const v = Number(e.target.value); set({ rainMax: v >= rain.max ? null : v }); }} />
          </div>
          <label className="f-row">
            <span>Humidity ≤ <b>{f.humidityMax === null ? 'any' : `${f.humidityMax}%`}</b></span>
            <input type="range" min={30} max={100} step={5} value={f.humidityMax ?? 100} aria-valuetext={f.humidityMax === null ? 'any' : `${f.humidityMax}%`}
              onChange={(e) => { const v = Number(e.target.value); set({ humidityMax: v >= 100 ? null : v }); }} />
          </label>
          </div>
        </section>

        <section>
          <p className="eyebrow">Getting in</p>
          <div className="f-grid">
            <label className="f-row">
              <span>Passport</span>
              <PassportSelect id="finder-passport" passport={passport} passports={passports} onPassport={onPassport} />
            </label>
            <label className="f-row">
              <span>Region</span>
              <select value={f.continent ?? ''} onChange={(e) => set({ continent: (e.target.value || null) as Continent | null })}>
                <option value="">Anywhere</option>
                {(Object.keys(CONTINENTS) as Continent[]).map((k) => <option key={k} value={k}>{CONTINENTS[k]}</option>)}
              </select>
            </label>
          </div>
          {passport ? (
            <>
              <fieldset className="f-visa">
                <legend>Entry you're OK with</legend>
                {VISA_OK.map((v) => {
                  const on = f.visa.includes(v);
                  return (
                    <label key={v}>
                      {/* At least one type stays ticked, so the list never empties by accident. */}
                      <input type="checkbox" checked={on} disabled={on && f.visa.length === 1}
                        onChange={() => set({ visa: VISA_OK.filter((x) => (x === v ? !on : f.visa.includes(x))) })} />
                      {VISA_LABEL[v]}
                    </label>
                  );
                })}
              </fieldset>
              {f.visa.includes('free') && (
                <label className="f-row f-inline">
                  <span>Visa-free stay of at least</span>
                  <select value={f.minDays} onChange={(e) => set({ minDays: Number(e.target.value) })}>
                    {[...new Set([...STAY, f.minDays])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n ? `${n} days` : 'any length'}</option>)}
                  </select>
                </label>
              )}
              {visaStatus && <p className="f-hint">{visaStatus}</p>}
            </>
          ) : <p className="f-hint">Pick a passport to only see places you can get into.</p>}
        </section>

        <section aria-live="polite">
          <p className="eyebrow">Top picks · {picks.length} {picks.length === 1 ? 'place fits' : 'places fit'}</p>
          {picks.length ? (
            <ol className="f-list">
              {picks.slice(0, SHOWN).map((p) => (
                <li key={p.iso3}>
                  <button type="button" onClick={() => onPick(p.iso3, p.month)}>
                    <span className="f-flag" aria-hidden="true">{flag(p.country.code)}</span>
                    <span><b>{p.country.name}</b><small>{whyLine(p, f, months.length > 1)}</small></span>
                    <em aria-label={`comfort score ${p.d.score}`}>{p.d.score}</em>
                  </button>
                </li>
              ))}
            </ol>
          ) : <p className="f-hint">Nothing fits all of that. Widen the temperature range, allow more rain or add a month.</p>}
          {picks.length > SHOWN && <p className="f-hint">…and {picks.length - SHOWN} more, lit up on the map.</p>}
          <details className="f-how">
            <summary>How picks are ranked</summary>
            <p>{RANKING}</p>
          </details>
        </section>

        <section>
          <p className="eyebrow">Weather twin</p>
          <p className="f-twin">
            <span>
            <select aria-label="A place you know" value={tw?.country ?? ''} onChange={(e) => (e.target.value ? setTwin({ country: e.target.value }) : set({ twin: null }))}>
              <option value="">A place you know…</option>
              {countries.map((c) => <option key={c.code} value={iso3Of(c)}>{flag(c.code)} {c.name}</option>)}
            </select>
            {' in '}
            <select aria-label="Its month" value={tw?.from ?? m} disabled={!tw} onChange={(e) => setTwin({ from: Number(e.target.value) })}>
              {MONTHS.map((k, i) => <option key={k} value={i + 1}>{k}</option>)}
            </select>
            </span>
            <span>
            {'feels like ___ in '}
            <select aria-label="Your travel month" value={tw?.to ?? months[0]} disabled={!tw} onChange={(e) => setTwin({ to: Number(e.target.value) })}>
              {MONTHS.map((k, i) => <option key={k} value={i + 1}>{k}</option>)}
            </select>
            </span>
          </p>
          {twinSrc && twinSrcMonth && (
            <>
              <p className="f-hint">{twinSrc.name} in {short(tw.from)}: {twinSrcMonth.avgDayTemp}° / {twinSrcMonth.avgNightTemp}°, {twinSrcMonth.rainfall} mm, {twinSrcMonth.humidity}% humidity, {twinSrcMonth.sunshine} h sun</p>
              <ol className="f-list">
                {twins.map((t) => (
                  <li key={t.iso3}>
                    <button type="button" onClick={() => onPick(t.iso3, tw.to)}>
                      <span className="f-flag" aria-hidden="true">{flag(t.country.code)}</span>
                      <span><b>{t.country.name}</b><small>{short(tw.to)}: {t.d.avgDayTemp}° / {t.d.avgNightTemp}°, {t.d.rainfall} mm, {t.d.humidity}% humidity, {t.d.sunshine} h sun</small></span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="f-hint">Closest by day and night temperature, rain, humidity and sunshine, each scaled to how much it varies worldwide.</p>
            </>
          )}
        </section>
      </div>
    </aside>
  );
};
