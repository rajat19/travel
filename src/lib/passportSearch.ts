// Passport autocomplete (#49): matching, ranking and the empty-query suggestions. Pure; scripts/passportSearch.test.ts covers it.
export interface Searchable { iso3: string; iso2?: string; name: string; aliases?: string[] }

export const SHOWN = 4; // options in the list
export const RECENT_KEY = 'wanderer:passports:v1';

/** Lower case, no accents, punctuation as spaces: "Côte d'Ivoire" → "cote d ivoire". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const tierOfName = (name: string, q: string) => {
  const n = fold(name);
  return n.startsWith(q) ? 1 : ` ${n}`.includes(` ${q}`) ? 2 : n.includes(q) ? 3 : Infinity;
};
/** 0 an exact ISO code, 1 the name starts with q, 2 a word in it does, 3 q is anywhere in it; aliases the same, after every name. */
const tierOf = (p: Searchable, q: string) =>
  q === p.iso3.toLowerCase() || q === p.iso2?.toLowerCase() ? 0
    : Math.min(tierOfName(p.name, q), ...(p.aliases ?? []).map((a) => tierOfName(a, q) + 3)); // so "sa" puts Saint Lucia before Georgia (Sakartvelo)

/** Every match, best tier first; within a tier the list's own (alphabetical) order. */
export const matchPassports = <T extends Searchable>(query: string, list: T[]): T[] => {
  const q = fold(query);
  if (!q) return [];
  return list.map((p) => [tierOf(p, q), p] as const).filter(([t]) => t < Infinity).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
};

/** Recently used passports from localStorage; anything unexpected reads as none. */
export const parseRecent = (raw: string | null): string[] => {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[A-Z]{3}$/.test(x)).slice(0, 3) : [];
  } catch { return []; }
};
export const withRecent = (recent: string[], iso3: string) => [iso3, ...recent.filter((x) => x !== iso3)].slice(0, 3);

/** Region subtags of the browser's languages: en-IN → IN. A bare "en" guesses nothing. */
export const regionsOf = (languages: readonly string[]) =>
  languages.flatMap((l) => { try { const r = new Intl.Locale(l).region; return r ? [r] : []; } catch { return []; } });

/** For an empty query: the current passport, recent ones, the language's region, then the list's first to make up SHOWN. */
export const suggestPassports = <T extends Searchable>(list: T[], current: string, recent: string[], regions: string[]): T[] => {
  const first = [current, ...recent];
  const rank = (p: T) => { const i = first.indexOf(p.iso3), j = regions.indexOf(p.iso2 ?? ''); return i >= 0 ? i : j >= 0 ? first.length + j : Infinity; };
  const picked = list.filter((p) => rank(p) < Infinity).sort((a, b) => rank(a) - rank(b));
  // ponytail: alphabetical filler for a first visit; a "popular passports" list if that looks odd.
  return [...picked, ...list.filter((p) => !picked.includes(p))].slice(0, SHOWN);
};
