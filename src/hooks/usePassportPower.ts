import { useEffect, useState } from 'react';
import { loadPassportPower, type PassportPower } from '@/lib/passport';

/** Passport ranks, visa unlocks and the changes feed; null until loaded. An optional extra, so a failure only logs. */
export const usePassportPower = (): PassportPower | null => {
  const [data, setData] = useState<PassportPower | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadPassportPower().then((d) => { if (!cancelled) setData(d); }, (e) => console.error(e));
    return () => { cancelled = true; };
  }, []);
  return data;
};
