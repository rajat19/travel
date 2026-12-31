import { useEffect, useState } from 'react';
import { loadPhenomena, type Phenomenon } from '@/lib/phenomena';

/** Seasonal phenomena; null until loaded. An optional extra, so a failure only logs. */
export const usePhenomena = (): Phenomenon[] | null => {
  const [data, setData] = useState<Phenomenon[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadPhenomena().then((d) => { if (!cancelled) setData(d); }, (e) => console.error(e));
    return () => { cancelled = true; };
  }, []);
  return data;
};
