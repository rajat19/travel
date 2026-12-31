// Passport autocomplete (#49): a WAI-ARIA combobox that shows 4 passports. Matching and suggestions live in lib/passportSearch.ts.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { findCountry } from '@/lib/data';
import { RECENT_KEY, SHOWN, matchPassports, parseRecent, regionsOf, suggestPassports, withRecent } from '@/lib/passportSearch';
import type { PassportOption } from './map/CommandBar';
import { flag } from './map/theme';
import './picker.css';

const readRecent = () => { try { return parseRecent(localStorage.getItem(RECENT_KEY)); } catch { return []; } };
const remember = (iso3: string) => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(withRecent(readRecent(), iso3))); } catch { /* storage blocked: no recents */ }
};
const POP_HEIGHT = 230; // about 4 options and the hint; below that much room the list opens upwards

interface Props { id: string; passport: string; passports: PassportOption[]; onPassport: (iso3: string) => void; label?: string }

export const PassportPicker: React.FC<Props> = ({ id, passport, passports, onPassport, label = 'Your passport' }) => {
  const [query, setQuery] = useState<string | null>(null); // null: not typing, so the box shows the chosen passport
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const list = useMemo(() => passports.map((p) => ({ ...p, aliases: findCountry(p.iso3)?.aliases })), [passports]);
  const typed = !!query?.trim();
  const matches = useMemo(() => !open ? [] : typed ? matchPassports(query!, list)
    : suggestPassports(list, passport, readRecent(), regionsOf(navigator.languages ?? [])), [open, typed, query, list, passport]);
  const shown = matches.slice(0, SHOWN);
  const chosen = passports.find((p) => p.iso3 === passport);

  const close = () => { setOpen(false); setQuery(null); };
  const start = () => { setOpen(true); setActive(0); };
  const choose = (iso3: string) => { if (iso3) remember(iso3); onPassport(iso3); close(); };

  // The list is portalled to <body> and fixed, so no scrolling panel or bottom sheet clips it. It opens upwards when the
  // visual viewport (the part the phone keyboard leaves) has more room above the box than below.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = box.current!.getBoundingClientRect(), vv = visualViewport, html = document.documentElement;
      const top = vv?.offsetTop ?? 0, bottom = top + (vv?.height ?? html.clientHeight);
      const up = bottom - r.bottom < POP_HEIGHT && r.top - top > bottom - r.bottom;
      const width = Math.min(Math.max(r.width, 280), html.clientWidth - 16);
      setPos({ left: Math.max(8, Math.min(r.left, html.clientWidth - width - 8)), width,
        ...(up ? { bottom: html.clientHeight - r.top + 6, maxHeight: r.top - top - 12 } : { top: r.bottom + 6, maxHeight: bottom - r.bottom - 12 }) });
    };
    place();
    addEventListener('resize', place);
    addEventListener('scroll', place, true);
    visualViewport?.addEventListener('resize', place);
    visualViewport?.addEventListener('scroll', place);
    return () => {
      removeEventListener('resize', place);
      removeEventListener('scroll', place, true);
      visualViewport?.removeEventListener('resize', place);
      visualViewport?.removeEventListener('scroll', place);
    };
  }, [open]);

  // Clicking outside closes. Blur covers most of it, but the map's drag handler keeps focus where it was.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) start();
      else if (shown.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === 'Enter' && open && shown[active]) {
      e.preventDefault();
      choose(shown[active].iso3);
    } else if (e.key === 'Escape' || e.key === 'Tab') close();
  };

  return (
    <span className="picker" ref={box}>
      <span className="picker-flag" aria-hidden="true">{query === null && chosen ? flag(chosen.iso2) : <Search size={14} />}</span>
      <input id={id} role="combobox" aria-label={label} aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={shown[active] ? `${id}-${shown[active].iso3}` : undefined}
        value={query ?? chosen?.name ?? ''} placeholder="Choose…" autoComplete="off" spellCheck={false} enterKeyHint="done"
        onChange={(e) => { setQuery(e.target.value); start(); }}
        onFocus={(e) => { e.target.select(); start(); }}
        onClick={() => { if (!open) start(); }}
        onBlur={close} onKeyDown={onKeyDown} />
      {passport && (
        <button type="button" className="picker-clear" aria-label="Clear passport" title="Clear" onClick={() => choose('')}><X size={14} /></button>
      )}
      {createPortal(
        // mousedown would move focus off the input and close the list before the click lands
        <div ref={pop} className="picker-pop" style={pos} hidden={!open} onMouseDown={(e) => e.preventDefault()}>
          <ul role="listbox" id={`${id}-list`} aria-label={label}>
            {shown.map((p, i) => (
              <li key={p.iso3} id={`${id}-${p.iso3}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)}
                onClick={() => { choose(p.iso3); (document.activeElement as HTMLElement | null)?.blur(); /* drops the phone keyboard */ }}>
                <i aria-hidden="true">{flag(p.iso2)}</i><span>{p.name}</span>{p.iso3 === passport && <small>current</small>}
              </li>
            ))}
          </ul>
          {!shown.length ? <p className="picker-hint">No passport matches</p>
            : matches.length > SHOWN && typed ? <p className="picker-hint">{matches.length - SHOWN} more, keep typing…</p>
            : !typed ? <p className="picker-hint">Type to search all {passports.length}</p> : null}
        </div>,
        document.body,
      )}
    </span>
  );
};
