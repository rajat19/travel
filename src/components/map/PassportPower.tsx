// Passport power (#7): the rank chip beside the passport picker, and the visa-layer panel with
// compare-two-passports, visa unlocks and the recent-changes feed.
import React, { useMemo, useState } from 'react';
import { findCountry } from '@/lib';
import type { VisaCategory } from '@/lib/visa';
import {
  ISSUERS, Issuer, PassportPower, SCORE_FORMULA, VisaState, VisaUnlock, unlocksFor,
} from '@/lib/passport';
import { PassportOption, PassportSelect } from './CommandBar';
import { VISA_LABEL, VisaKind, flag } from './theme';
import './passport.css';

export const RankChip: React.FC<{ passport: string; power: PassportPower | null }> = ({ passport, power }) => {
  const r = power?.ranks[passport];
  if (!r) return null;
  const total = Object.keys(power.ranks).length;
  return (
    <span className="rank-chip" title={`Mobility score ${r.score}: ${SCORE_FORMULA}`}>
      #{r.rank}<small> of {total}</small>
    </span>
  );
};

const nameOf = (iso3: string) => {
  const c = findCountry(iso3);
  return `${flag(c?.iso2)} ${c?.name ?? iso3}`;
};
const issuerFlag = (i: Issuer) => (i === 'SCHENGEN' ? '🇪🇺' : flag(i));
const stateLabel = (s: VisaState) => (s === null ? 'No data' : typeof s === 'number' ? `Visa-free (${s} days)` : VISA_LABEL[s as VisaKind]);
const shortDate = (d: string, year?: 'numeric') => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year, timeZone: 'UTC' });
const documentsLabel = (u: VisaUnlock) => (u.documents.length > 1 ? 'Visa or residence permit' : u.documents[0] === 'visa' ? 'Visa' : 'Residence permit');

interface PanelProps {
  power: PassportPower;
  passport: string;
  requirements: Record<string, VisaCategory>;
  passports: PassportOption[];
  passport2: string; // '' when not comparing
  onPassport2: (iso3: string) => void;
  both: Record<string, VisaCategory> | null; // the weaker of the two passports, once both have loaded
}

/** Lives in the legend on the visa layer. Collapsed on phones, where the legend sits over the map. */
export const PassportPanel: React.FC<PanelProps> = ({ power, passport, requirements, passports, passport2, onPassport2, both }) => {
  const [open] = useState(() => matchMedia('(min-width: 721px)').matches);
  const r = power.ranks[passport];
  const count = (k: VisaCategory) => (both ? Object.values(both).filter((v) => v === k).length : 0);
  const free = count('free'), voa = count('voa');

  // Unlocks for this passport, grouped by who issued the visa, then by destination.
  const mine = useMemo(() => unlocksFor(passport, requirements, power.unlocks), [passport, requirements, power.unlocks]);
  const issuers = (Object.keys(ISSUERS) as Issuer[]).filter((i) => mine.some((u) => u.issuers.includes(i)));
  const [picked, setIssuer] = useState<Issuer>('US');
  const issuer = issuers.includes(picked) ? picked : issuers[0];
  const byDest = new Map<string, VisaUnlock[]>();
  for (const u of mine) if (u.issuers.includes(issuer)) byDest.set(u.destination, [...(byDest.get(u.destination) ?? []), u]);
  const unlockCount = new Set(mine.map((u) => u.destination)).size;

  const recent = power.changes
    .flatMap((run) => run.changes.filter((c) => c.passport === passport || c.passport === passport2).map((c) => ({ ...c, date: run.date })))
    .slice(0, 8);

  return (
    <details className="pp" open={open}>
      <summary>
        {both ? <>Together: <b>{free}</b> visa-free, <b>{voa}</b> on arrival</> : <>Passport power{r && <> · <b>#{r.rank}</b> of {Object.keys(power.ranks).length}</>}</>}
      </summary>
      <p className="pp-note">
        {[passport, passport2].filter((p) => power.ranks[p]).map((p) => (
          <React.Fragment key={p}>{nameOf(p)}: score <b>{power.ranks[p].score}</b>, #{power.ranks[p].rank} · </React.Fragment>
        ))}
        Mobility score: {SCORE_FORMULA}.
      </p>

      <label className="passport pp-compare">
        <span>Travelling with</span>
        <PassportSelect id="passport2" label="Second passport, to compare" passport={passport2}
          passports={passports.filter((p) => p.iso3 !== passport)} onPassport={onPassport2} />
      </label>
      {/* While the second file loads, or if it fails, the legend above says so. */}
      {both && <p className="pp-both">You can both go visa-free to <b>{free}</b> {free === 1 ? 'country' : 'countries'}, and to <b>{voa}</b> more with visa on arrival. The map shows the weaker passport.</p>}

      {unlockCount > 0 && (
        <details className="pp-sub">
          <summary>With a {ISSUERS[issuer]} visa you also unlock <b>{byDest.size}</b> more</summary>
          <div className="seg pp-issuers" role="group" aria-label="Visa or residence permit from">
            {issuers.map((i) => (
              <button key={i} type="button" aria-pressed={i === issuer} onClick={() => setIssuer(i)}>{issuerFlag(i)} {ISSUERS[i]}</button>
            ))}
          </div>
          <p className="pp-warn">Verify before travel. Rules change, and the airline and border officer have the final say.</p>
          <p className="pp-note">With a valid {ISSUERS[issuer]} visa or residence permit, a {nameOf(passport)} passport also gets you into:</p>
          <ul className="pp-list">
            {[...byDest].map(([dest, rows]) => (
              <li key={dest}>
                <b>{nameOf(dest)}</b> {rows[0].grants === 'free' ? 'visa-free' : 'visa on arrival'}{rows[0].days ? `, up to ${rows[0].days} days` : ''}
                {rows.map((u) => (
                  <small key={u.source + u.documents.join()}>
                    {documentsLabel(u)}: {u.conditions} <a href={u.source} target="_blank" rel="noreferrer">Official source</a>, checked {shortDate(u.lastVerified, 'numeric')}
                  </small>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="pp-sub">
        <summary>What changed recently</summary>
        {recent.length ? (
          <ul className="pp-list">
            {recent.map((c) => (
              <li key={c.date + c.passport + c.destination}>
                {passport2 && <>{flag(findCountry(c.passport)?.iso2)} → </>}<b>{nameOf(c.destination)}</b>: {stateLabel(c.from)} → <b>{stateLabel(c.to)}</b>
                <small>{shortDate(c.date)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pp-note">
            {power.changes.length
              ? `No changes for this passport since ${shortDate(power.changes[power.changes.length - 1].date)}.`
              : 'Nothing yet. The weekly visa sync lists changes here as they happen.'}
          </p>
        )}
      </details>
    </details>
  );
};
