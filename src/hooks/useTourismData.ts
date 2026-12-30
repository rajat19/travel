import { useState, useEffect } from 'react';
import { loadCountries, MONTHS } from '@/lib/data';
import { CountryData } from '@/types';

interface UseTourismDataReturn {
  tourismData: CountryData[];
  months: string[];
  loading: boolean;
  error: string | null;
}

export const useTourismData = (): UseTourismDataReturn => {
  const [tourismData, setTourismData] = useState<CountryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCountries().then(
      data => { if (!cancelled) setTourismData(data); },
      err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load data'); },
    ).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return { tourismData, months: MONTHS, loading, error };
};
