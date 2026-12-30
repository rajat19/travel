import { useEffect, useMemo, useState } from 'react';
import { loadRegistry, loadVisa, CountryEntry, VisaFile } from '@/lib/data';
import { VisaCategory } from '@/lib/visa';

export interface UseVisaDataReturn {
  loading: boolean; // the passport list is loading
  error: string | null; // the passport list failed, so there is nothing to pick
  passportError: string | null; // the selected passport's file failed; the passport list stays usable
  // passport ISO3 -> destination ISO3 -> category; only passports passed to the hook are loaded
  byPassport: Record<string, Record<string, VisaCategory>>;
  // passport ISO3 -> destination ISO3 -> visa-free days, where the dataset gives them
  daysByPassport: Record<string, Record<string, number>>;
  passports: string[]; // ISO3, sorted
  iso3ToName: Record<string, string>;
}

/** Loads the passport list, plus the visa file of `passportIso3` when given. */
export const useVisaData = (passportIso3?: string): UseVisaDataReturn => {
  const [registry, setRegistry] = useState<CountryEntry[] | null>(null);
  const [files, setFiles] = useState<Record<string, VisaFile>>({});
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [visaError, setVisaError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadRegistry().then(
      r => { if (!cancelled) setRegistry(r); },
      e => { if (!cancelled) setRegistryError(e.message); },
    );
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setVisaError(null);
    if (!passportIso3) return;
    let cancelled = false;
    loadVisa(passportIso3).then(
      f => { if (!cancelled) setFiles(prev => ({ ...prev, [passportIso3]: f })); },
      e => { if (!cancelled) setVisaError(e.message); },
    );
    return () => { cancelled = true; };
  }, [passportIso3]);

  const byPassport = useMemo(
    () => Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.requirements])), [files]);
  const daysByPassport = useMemo(
    () => Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.days])), [files]);
  const passports = useMemo(
    () => (registry ?? []).filter(c => c.passport).map(c => c.iso3).sort(), [registry]);
  const iso3ToName = useMemo(
    () => Object.fromEntries((registry ?? []).map(c => [c.iso3, c.name])), [registry]);

  return {
    loading: !registry && !registryError,
    error: registryError,
    passportError: visaError,
    byPassport,
    daysByPassport,
    passports,
    iso3ToName,
  };
};
