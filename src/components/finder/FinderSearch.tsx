import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { loadRegistry } from '@/lib/data';
import { parseTripQuery, type TripQuery } from '@/lib/tripQuery';
import './search.css';

/** "Describe your trip" box (#11): fills the finder from free text and shows what it took from it. */
export const FinderSearch: React.FC<{ onSearch: (r: TripQuery) => void }> = ({ onSearch }) => {
  const [result, setResult] = useState<TripQuery | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get('q') ?? '').trim();
    if (!text) return setResult(null);
    const r = parseTripQuery(text, await loadRegistry()); // already loaded by the map
    setResult(r);
    if (r.understood.length) onSearch(r); // nothing understood: keep the filters as they are
  };
  return (
    <>
      <form className="f-search" role="search" onSubmit={submit}>
        <input name="q" type="search" aria-label="Describe your trip" placeholder="Warm in Feb, visa-free for Indians" autoComplete="off" enterKeyHint="search" />
        <button type="submit" aria-label="Fill in the filters"><Search size={16} /></button>
      </form>
      <div aria-live="polite">
        {result && (
          <>
            {result.understood.length ? (
              <ul className="f-chips" aria-label="Understood">{result.understood.map((s) => <li key={s}>{s}</li>)}</ul>
            ) : <p className="f-hint">No filters in that. Try a month, “warm”, “dry”, a region or “Indian passport”.</p>}
            {result.ignored.length > 0 && (
              <div className="f-hint f-ignored">Not understood: <ul className="f-chips off" aria-label="Not understood">{result.ignored.map((s) => <li key={s}>{s}</li>)}</ul></div>
            )}
          </>
        )}
      </div>
    </>
  );
};
