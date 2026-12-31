// Passport power (#7): mobility score and rank, two passports together, visa unlocks and the changes feed.
// Pure functions are shared by scripts/build_data.ts and the app; scripts/check_passport.ts tests them.
import { getJson, once } from './data';
import type { VisaCategory } from './visa';

/** Points per destination; anything else (visa required, no admission) scores 0. */
const POINTS: Partial<Record<VisaCategory, number>> = { free: 1, voa: 1, evisa: 0.5 };
export const SCORE_FORMULA = 'visa-free and visa on arrival count 1, eVisa/ETA 0.5, visa required 0';

export const mobilityScore = (requirements: Record<string, VisaCategory>) =>
  Object.values(requirements).reduce((sum, k) => sum + (POINTS[k] ?? 0), 0);

/** public/data/v1/passport_rank.json: passport iso3 -> score and rank (1 = strongest). */
export type PassportRanks = Record<string, { score: number; rank: number }>;

/** Standard competition ranking ("1224"): equal scores share a rank and the next rank skips. */
export const rankPassports = (scores: Record<string, number>): PassportRanks => {
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out: PassportRanks = {};
  sorted.forEach(([p, score], i) => {
    const prev = sorted[i - 1];
    out[p] = { score, rank: prev && prev[1] === score ? out[prev[0]].rank : i + 1 };
  });
  return out;
};

const STRENGTH: VisaCategory[] = ['none', 'sticker', 'evisa', 'voa', 'free']; // weakest first

/**
 * Where two passports can travel together: for each destination, the weaker of the two requirements.
 * A passport's own country counts as visa-free for it. Destinations without data for both are left out.
 */
export const intersect = (
  a: { passport: string; requirements: Record<string, VisaCategory> },
  b: { passport: string; requirements: Record<string, VisaCategory> },
): Record<string, VisaCategory> => {
  const of = (f: typeof a, dest: string) => STRENGTH.indexOf(dest === f.passport ? 'free' : f.requirements[dest]);
  const out: Record<string, VisaCategory> = {};
  for (const dest of new Set([...Object.keys(a.requirements), ...Object.keys(b.requirements), a.passport, b.passport])) {
    const weaker = Math.min(of(a, dest), of(b, dest));
    if (weaker >= 0) out[dest] = STRENGTH[weaker];
  }
  return out;
};

/** Who issued the visa or residence permit that unlocks entry. Keys are iso2, except Schengen. */
export const ISSUERS = { US: 'US', GB: 'UK', SCHENGEN: 'Schengen', CA: 'Canada', JP: 'Japan', AU: 'Australia' } as const;
export type Issuer = keyof typeof ISSUERS;

/** One row of data/visa_unlocks.json, curated by hand from official sources. */
export interface VisaUnlock {
  destination: string; // iso3 of the country that lets you in
  issuers: Issuer[];
  documents: ('visa' | 'residence')[];
  grants: 'free' | 'voa';
  days?: number;
  passports?: string[]; // only these nationalities (iso3); absent = any passport that would otherwise need a visa
  conditions: string;
  source: string; // official https URL
  lastVerified: string; // YYYY-MM-DD
}

/** Unlocks that help this passport: it would otherwise need a visa (eVisa included) for the destination. */
export const unlocksFor = (passport: string, requirements: Record<string, VisaCategory>, unlocks: VisaUnlock[]) =>
  unlocks.filter((u) => u.destination !== passport && (!u.passports || u.passports.includes(passport)) &&
    (requirements[u.destination] === 'sticker' || requirements[u.destination] === 'evisa'));

/** A requirement as the changes feed stores it: a category, visa-free days, or null for no data. */
export type VisaState = Exclude<VisaCategory, 'n/a' | 'other'> | number | null;
export interface VisaChange { passport: string; destination: string; from: VisaState; to: VisaState }
/** data/visa_changes.json, newest run first; written by scripts/visa_diff.ts in the weekly sync. */
export type VisaChangeRun = { date: string; changes: VisaChange[] };

export interface PassportPower { ranks: PassportRanks; unlocks: VisaUnlock[]; changes: VisaChangeRun[] }
export const loadPassportPower = once(async (): Promise<PassportPower> => {
  const [ranks, unlocks, changes] = await Promise.all([
    getJson<PassportRanks>('passport_rank.json'),
    getJson<VisaUnlock[]>('visa_unlocks.json'),
    getJson<VisaChangeRun[]>('visa_changes.json'),
  ]);
  return { ranks, unlocks, changes };
});
