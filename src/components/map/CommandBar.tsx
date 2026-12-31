import React from 'react';
import { GlobeIcon, MapIcon, Moon, Sun } from 'lucide-react';
import { LAYERS, Layer, flag } from './theme';

export type PassportOption = { iso3: string; iso2?: string; name: string };

interface Props {
  layer: Layer;
  onLayer: (layer: Layer) => void;
  passport: string;
  passports: PassportOption[];
  onPassport: (iso3: string) => void;
  dark: boolean;
  onToggleDark: () => void;
  globe: boolean;
  onGlobe?: () => void; // absent on layers the globe can't show
  finderOpen: boolean;
  onFinder: () => void;
  children?: React.ReactNode; // shown right after the passport picker (the passport's rank)
}

/** Native select: keyboard type-ahead and the phone's own picker for free. */
export const PassportSelect: React.FC<{ id: string; passport: string; passports: PassportOption[]; onPassport: (iso3: string) => void; label?: string }> = ({ id, passport, passports, onPassport, label = 'Your passport' }) => (
  <select id={id} value={passport} onChange={(e) => onPassport(e.target.value)} aria-label={label}>
    <option value="">Choose…</option>
    {passports.map((p) => <option key={p.iso3} value={p.iso3}>{flag(p.iso2)} {p.name}</option>)}
  </select>
);

/** The one floating command bar: Layer · Passport (the month lives on the year dial). */
export const CommandBar: React.FC<Props> = ({ layer, onLayer, passport, passports, onPassport, dark, onToggleDark, globe, onGlobe, finderOpen, onFinder, children }) => (
  <nav className="cmdbar glass" aria-label="Map controls">
    <span className="brand">Wanderer</span>
    <div className="seg" role="group" aria-label="Map layer">
      {(Object.keys(LAYERS) as Layer[]).map((k) => (
        <button key={k} type="button" aria-pressed={layer === k} onClick={() => onLayer(k)}>{LAYERS[k]}</button>
      ))}
    </div>
    <label className="passport">
      <span>Passport</span>
      <PassportSelect id="passport" passport={passport} passports={passports} onPassport={onPassport} />
    </label>
    {children}
    <button type="button" className="finder" aria-pressed={finderOpen} onClick={onFinder} aria-label="Where should I go?" title="Tell us what you want, we find where and when (F)">
      ✦ <span>Where should I go?</span>
    </button>
    {onGlobe && (
      <button type="button" className="icon-btn" onClick={onGlobe} aria-label={globe ? 'Show the flat map' : 'Show a globe'} title={globe ? 'Flat map' : 'Globe'}>
        {globe ? <MapIcon size={16} /> : <GlobeIcon size={16} />}
      </button>
    )}
    <button type="button" className="icon-btn" onClick={onToggleDark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  </nav>
);
