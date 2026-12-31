// Schemas and readers for data/, the source of truth. Used by build_data.ts and visa_diff.ts.
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { MONTHS, type VisaFile } from '../src/lib/data';
import { normalizeVisaRequirement } from '../src/lib/visa';
import { ISSUERS, type Issuer, type PassportRanks, type VisaChangeRun, type VisaUnlock } from '../src/lib/passport';
import { KINDS, isOn, type Kind, type Phenomenon } from '../src/lib/phenomena';

const Code2 = z.string().regex(/^[A-Z]{2}$/);
const Code3 = z.string().regex(/^[A-Z]{3}$/);
const LatLng = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);
const Month = z.strictObject({
  avgDayTemp: z.number().min(-50).max(55),
  avgNightTemp: z.number().min(-60).max(45),
  rainfall: z.number().min(0).max(3000),
  description: z.string().optional(),
  bestTime: z.enum(['best', 'okay', 'avoid']),
  // Written by scripts/build_climate.ts; optional so hand-edited months still validate.
  wetDays: z.number().min(0).max(31).optional(),
  humidity: z.number().min(0).max(100).optional(),
  dewPoint: z.number().min(-60).max(35).optional(),
  sunshine: z.number().min(0).max(24).optional(),
  seaTemp: z.number().min(-3).max(36).optional(),
  stormRisk: z.number().min(0).max(1).optional(),
  score: z.number().int().min(0).max(100).optional(),
});
// A month may be missing (the map shows "no data"), but never half-filled.
const Monthly = z.strictObject(Object.fromEntries(MONTHS.map(m => [m, Month.optional()])) as Record<string, z.ZodOptional<typeof Month>>);

export const Registry = z.array(z.strictObject({
  iso2: Code2,
  iso3: Code3,
  numeric: z.string().regex(/^\d{3}$/).optional(),
  name: z.string().min(1),
  aliases: z.array(z.string().min(1)).optional(),
  centroid: LatLng,
})).superRefine((rows, ctx) => {
  for (const key of ['iso2', 'iso3', 'numeric'] as const) {
    const seen = new Set<string>();
    for (const r of rows) {
      const v = r[key];
      if (v && seen.has(v)) ctx.addIssue({ code: 'custom', message: `duplicate ${key} ${v}` });
      if (v) seen.add(v);
    }
  }
});

export const Climate = z.record(Code2, z.strictObject({
  monthlyData: Monthly,
  regions: z.array(z.strictObject({
    name: z.string(),
    description: z.string(),
    coordinates: LatLng.optional(),
    monthlyData: Monthly,
  })).optional(),
}));

// data/climate_regions.json from scripts/build_climate.ts: admin-1 regions keyed by ISO 3166-2
// (Natural Earth's own id where a region has none, e.g. AUS-1932 Jervis Bay).
export const Regions = z.record(z.string().regex(/^[A-Z]{2,3}-[A-Z0-9]{1,4}$/), z.strictObject({
  country: Code2,
  name: z.string().min(1),
  monthlyData: Monthly,
}));

const Requirement = z.string().refine(v => normalizeVisaRequirement(v).category !== 'other', {
  message: 'unknown requirement; teach normalizeVisaRequirement in src/lib/visa.ts about it',
});
const VisaRow = z.tuple([Code3, Code3, Requirement]);

const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10); // UTC, so allow for time zones ahead of it
const IsoDate = z.iso.date().refine(d => d <= tomorrow, { message: 'date is in the future' });

export const VisaUnlocks = z.array(z.strictObject({
  destination: Code3,
  issuers: z.array(z.enum(Object.keys(ISSUERS) as [Issuer, ...Issuer[]])).min(1),
  documents: z.array(z.enum(['visa', 'residence'])).min(1),
  grants: z.enum(['free', 'voa']),
  days: z.number().int().positive().optional(),
  passports: z.array(Code3).min(1).optional(),
  conditions: z.string().min(1).max(300),
  source: z.url({ protocol: /^https$/ }), // an official page that states the rule
  lastVerified: IsoDate,
})) satisfies z.ZodType<VisaUnlock[]>;

const VisaState = z.union([z.enum(['free', 'voa', 'evisa', 'sticker', 'none']), z.number().int().positive(), z.null()]);
export const VisaChanges = z.array(z.strictObject({
  date: IsoDate,
  changes: z.array(z.strictObject({ passport: Code3, destination: Code3, from: VisaState, to: VisaState })).min(1),
})) satisfies z.ZodType<VisaChangeRun[]>;

export const PassportRank = z.record(Code3, z.strictObject({
  score: z.number().min(0),
  rank: z.number().int().min(1),
})) satisfies z.ZodType<PassportRanks>;

const MonthNo = z.number().int().min(1).max(12);
export const Phenomena = z.array(z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(1).max(40),
  kind: z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]),
  countries: z.array(Code3).min(1),
  points: z.array(LatLng).min(1).optional(),
  start: MonthNo,
  end: MonthNo,
  peak: MonthNo.optional(),
  varies: z.literal(true).optional(), // a lunar or moving date
  note: z.string().min(1).max(160),
  source: z.url({ protocol: /^https$/ }), // a page that states the timing
}).refine(p => !p.peak || isOn(p, p.peak), { message: 'peak is outside start..end' }))
  .superRefine((rows, ctx) => {
    const seen = new Set<string>();
    for (const { id } of rows) {
      if (seen.has(id)) ctx.addIssue({ code: 'custom', message: `duplicate id ${id}` });
      seen.add(id);
    }
  }) satisfies z.ZodType<Phenomenon[]>;

export const readJson =<T extends z.ZodType>(schema: T, path: string): z.infer<T> => {
  const r = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (!r.success) throw new Error(`${path}:\n${z.prettifyError(r.error)}`);
  return r.data;
};

/** passport-index-dataset tidy ISO3 CSV: Passport,Destination,Requirement */
export const readVisaCsv = (path: string) => {
  const [header, ...lines] = readFileSync(path, 'utf8').trim().split(/\r?\n/);
  if (header !== 'Passport,Destination,Requirement') throw new Error(`${path}: unexpected header "${header}"`);
  return lines.map((line, i) => {
    const r = VisaRow.safeParse(line.split(','));
    if (!r.success) throw new Error(`${path}:${i + 2} "${line}":\n${z.prettifyError(r.error)}`);
    return r.data;
  });
};

export const visaByPassport = (rows: [string, string, string][]) => {
  const files = new Map<string, VisaFile>();
  for (const [passport, dest, raw] of rows) {
    const { category, days } = normalizeVisaRequirement(raw);
    if (category === 'n/a') continue; // -1 = the passport's own country
    if (!files.has(passport)) files.set(passport, { passport, requirements: {}, days: {} });
    const f = files.get(passport)!;
    f.requirements[dest] = category;
    if (days) f.days[dest] = days;
  }
  return files;
};

/** Read and validate everything in data/, including cross-references to the registry. */
export const loadData = () => {
  const registry = readJson(Registry, 'data/countries.json');
  const climate = readJson(Climate, 'data/climate.json');
  const regions = readJson(Regions, 'data/climate_regions.json');
  const visa = readVisaCsv('data/visa_tidy_iso3.csv');
  const unlocks = readJson(VisaUnlocks, 'data/visa_unlocks.json');
  const changes = readJson(VisaChanges, 'data/visa_changes.json');
  const phenomena = readJson(Phenomena, 'data/phenomena.json');
  const iso2 = new Set(registry.map(c => c.iso2));
  const iso3 = new Set(registry.map(c => c.iso3));
  const missing = new Set([
    ...[...Object.keys(climate), ...Object.values(regions).map(r => r.country)].filter(c => !iso2.has(c)),
    ...visa.flatMap(([p, d]) => [p, d]).filter(c => !iso3.has(c)),
    ...unlocks.flatMap(u => [u.destination, ...(u.passports ?? [])]).filter(c => !iso3.has(c)),
    ...changes.flatMap(r => r.changes.flatMap(c => [c.passport, c.destination])).filter(c => !iso3.has(c)),
    ...phenomena.flatMap(p => p.countries).filter(c => !iso3.has(c)),
  ]);
  if (missing.size) throw new Error(`Codes missing from data/countries.json: ${[...missing].join(', ')}`);
  return { registry, climate, regions, visa, unlocks, changes, phenomena };
};
