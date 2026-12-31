import { useSyncExternalStore } from 'react';
import { Mark, NO_TRAVEL, TRAVEL_KEY, Travel, parseTravel, withMark } from '@/lib/travel';

// One copy for the page, so the drawer, legend and map agree. Other tabs catch up through the storage event.
const read = () => { try { return parseTravel(localStorage.getItem(TRAVEL_KEY)); } catch { return NO_TRAVEL; } };
let travel: Travel | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
addEventListener('storage', (e) => { if (e.key === TRAVEL_KEY || e.key === null) { travel = read(); emit(); } });

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snapshot = () => (travel ??= read());

export const setMark = (iso3: string, mark: Mark | null) => {
  travel = withMark(snapshot(), iso3, mark);
  try { localStorage.setItem(TRAVEL_KEY, JSON.stringify(travel)); } catch { /* storage blocked or full: the marks last until reload */ }
  emit();
};

export const useTravel = () => useSyncExternalStore(subscribe, snapshot);
