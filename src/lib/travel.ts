// Personal travel map (#9): the marks kept in localStorage, and the stats behind the My map legend and poster.
// Pure; scripts/travel.test.ts runs it. The React store is src/hooks/useTravel.ts.
import * as z from 'zod/mini';
import { continentOf } from './finder';

export const TRAVEL_KEY = 'wanderer:travel:v1';
export type Mark = 'visited' | 'wishlist';
export interface Travel { visited: string[]; wishlist: string[] } // ISO3 codes
export const NO_TRAVEL: Travel = { visited: [], wishlist: [] };

const Codes = z.array(z.string().check(z.regex(/^[A-Z]{3}$/)));
const Stored = z.object({ visited: Codes, wishlist: Codes });

/** The stored value, or no marks if it is missing, corrupt or not this shape. A country in both lists counts as visited. */
export const parseTravel = (raw: string | null): Travel => {
  let json: unknown;
  try { json = JSON.parse(raw ?? 'null'); } catch { return NO_TRAVEL; }
  const r = Stored.safeParse(json);
  if (!r.success) return NO_TRAVEL;
  const visited = [...new Set(r.data.visited)];
  return { visited, wishlist: [...new Set(r.data.wishlist)].filter((c) => !visited.includes(c)) };
};

export const markOf = (t: Travel, iso3?: string): Mark | undefined =>
  !iso3 ? undefined : t.visited.includes(iso3) ? 'visited' : t.wishlist.includes(iso3) ? 'wishlist' : undefined;

/** Put a country in one list, or in none; it leaves the other. */
export const withMark = (t: Travel, iso3: string, mark: Mark | null): Travel => ({
  visited: [...t.visited.filter((c) => c !== iso3), ...(mark === 'visited' ? [iso3] : [])],
  wishlist: [...t.wishlist.filter((c) => c !== iso3), ...(mark === 'wishlist' ? [iso3] : [])],
});

export const CONTINENT_COUNT = 7; // the finder's six, plus Antarctica
export interface TravelStats { visited: number; wishlist: number; total: number; percent: number; continents: number }

/** Only codes the registry knows count. Percent is of every registry country; continents are the finder's plus Antarctica. */
export const travelStats = (t: Travel, registry: { iso2: string; iso3: string }[]): TravelStats => {
  const iso2 = new Map(registry.map((c) => [c.iso3, c.iso2]));
  const visited = t.visited.filter((c) => iso2.has(c));
  const continents = new Set(visited.map((c) => (iso2.get(c) === 'AQ' ? 'an' : continentOf(iso2.get(c)!))).filter(Boolean));
  return {
    visited: visited.length,
    wishlist: t.wishlist.filter((c) => iso2.has(c)).length,
    total: registry.length,
    percent: registry.length ? (visited.length / registry.length) * 100 : 0,
    continents: continents.size,
  };
};

/** "0.4%" and "4.2%" under ten, so one country never reads as 0%; "18%" above. */
export const formatPercent = (p: number) => `${p > 0 && p < 9.95 ? p.toFixed(1) : Math.round(p)}%`;
