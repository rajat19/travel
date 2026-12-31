// Natural-language trip search (#11): a rule-based parser from free text to the finder's filters. No network.
// docs/nl-search.md describes the LLM upgrade, which would return this same shape. scripts/tripQuery.test.ts holds the cases.
import type { CountryEntry } from './data';
import { CONTINENTS, DEFAULT_FINDER, TEMP_RANGE, VISA_OK, type Continent, type Finder, type VisaOk } from './finder';

export interface TripQuery {
  finder: Finder; // DEFAULT_FINDER plus whatever the query set
  passport?: string; // iso3, only for passports with visa data
  understood: string[]; // one label per filter the query set
  ignored: string[]; // phrases no rule understood, e.g. "beach", "under 8h flight"
}

const MONTH_RE = String.raw`jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may(?!\s+(?:i|we|you|be|have|go|want|need|not|also)\b)|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?`;
const monthOf = (w: string) => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(w.slice(0, 3).toLowerCase()) + 1;
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// ponytail: northern-hemisphere seasons; a southern passport or region could flip them.
const SEASONS: Record<string, number[]> = { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], fall: [9, 10, 11], winter: [12, 1, 2] };

// Average daytime high, °C. Words widen each other ("warm or hot"); "not too hot" and numbers narrow.
const TEMP: Record<string, [number, number]> = { hot: [28, 40], warm: [22, 32], mild: [15, 24], cool: [8, 18], cold: [-10, 8] };
const NOT_TEMP: Record<string, [number, number]> = { hot: [15, 28], warm: [-10, 22], cool: [18, 40], cold: [15, 40] };
const TEMP_WORD: Record<string, string> = { scorching: 'hot', balmy: 'warm', temperate: 'mild', chilly: 'cool', freezing: 'cold' };
const tempWord = (w: string) => TEMP_WORD[w.toLowerCase()] ?? w.toLowerCase();
const DRY_MM = 50; // "dry": the rain slider's mm limit
const LOW_HUMIDITY = 60;

// ponytail: sub-regions map to their whole continent (the finder filters by continent only).
const REGIONS: Record<string, Continent> = {
  africa: 'af', african: 'af', 'north africa': 'af', 'east africa': 'af', 'west africa': 'af', 'southern africa': 'af',
  asia: 'as', asian: 'as', 'southeast asia': 'as', 'south east asia': 'as', 'south asia': 'as', 'east asia': 'as', 'central asia': 'as', 'middle east': 'as',
  europe: 'eu', european: 'eu', 'eastern europe': 'eu', 'western europe': 'eu', scandinavia: 'eu', balkans: 'eu', mediterranean: 'eu',
  'north america': 'na', 'central america': 'na', caribbean: 'na',
  'south america': 'sa', 'latin america': 'sa',
  oceania: 'oc', pacific: 'oc', 'south pacific': 'oc', australasia: 'oc',
};

// Registry names and aliases cover "from India" and "Japan passport"; people need demonyms.
const DEMONYMS: Record<string, string> = {
  indian: 'IND', american: 'USA', british: 'GBR', brit: 'GBR', english: 'GBR', scottish: 'GBR', welsh: 'GBR', canadian: 'CAN',
  australian: 'AUS', aussie: 'AUS', 'new zealander': 'NZL', kiwi: 'NZL', irish: 'IRL', german: 'DEU', french: 'FRA', italian: 'ITA',
  spanish: 'ESP', spaniard: 'ESP', portuguese: 'PRT', dutch: 'NLD', belgian: 'BEL', swiss: 'CHE', austrian: 'AUT', swedish: 'SWE',
  swede: 'SWE', norwegian: 'NOR', danish: 'DNK', dane: 'DNK', finnish: 'FIN', finn: 'FIN', icelandic: 'ISL', polish: 'POL',
  czech: 'CZE', hungarian: 'HUN', romanian: 'ROU', bulgarian: 'BGR', croatian: 'HRV', serbian: 'SRB', greek: 'GRC', turkish: 'TUR',
  russian: 'RUS', ukrainian: 'UKR', israeli: 'ISR', emirati: 'ARE', saudi: 'SAU', egyptian: 'EGY', moroccan: 'MAR', nigerian: 'NGA',
  ghanaian: 'GHA', kenyan: 'KEN', ethiopian: 'ETH', 'south african': 'ZAF', pakistani: 'PAK', bangladeshi: 'BGD', 'sri lankan': 'LKA',
  nepali: 'NPL', nepalese: 'NPL', chinese: 'CHN', taiwanese: 'TWN', japanese: 'JPN', korean: 'KOR', 'south korean': 'KOR',
  filipino: 'PHL', filipina: 'PHL', indonesian: 'IDN', malaysian: 'MYS', singaporean: 'SGP', thai: 'THA', vietnamese: 'VNM',
  iranian: 'IRN', mexican: 'MEX', brazilian: 'BRA', argentinian: 'ARG', argentine: 'ARG', chilean: 'CHL', colombian: 'COL',
  peruvian: 'PER', venezuelan: 'VEN', cuban: 'CUB', jamaican: 'JAM',
};
const CODES: Record<string, string> = { us: 'USA', 'u.s.': 'USA', usa: 'USA', 'u.s.a.': 'USA', uk: 'GBR', 'u.k.': 'GBR' };

// Trimmed from both ends of each leftover phrase, so "a trip to Japan" reports "Japan".
const FILLER = new Set(`a an the in on at to for of from with and or but by i i'm im me my we we're us our you want wanna need looking
  look find show give somewhere anywhere someplace place places spot spots trip trips travel travelling traveling go going get getting
  holiday holidays vacation vacations break where should could would can will may please something destination destinations country
  countries visit visiting during time season weather around early mid late end beginning that this is are be it some good nice great
  ideally maybe also like just very really too so ok okay fine passport passports citizen citizens holder holders people`.split(/\s+/));

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alt = (words: string[]) => [...words].sort((a, b) => b.length - a.length).map(esc).join('|');
const N = String.raw`(-?\d+(?:\.\d+)?)`;
// A temperature unit must be there (°, degrees, C or F), so "under 8h" or "30 days" never reads as a temperature.
const U = String.raw`(?=\s*(?:°|º|deg|c\b|f\b|celsius|fahrenheit))\s*(?:°|º|degrees?|deg)?\s*(c\b|f\b|celsius|fahrenheit)?`;
const toC = (n: string, unit?: string) => Math.round(unit?.[0].toLowerCase() === 'f' ? ((Number(n) - 32) * 5) / 9 : Number(n));
const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Rule = [RegExp, (m: string[], before: string) => boolean | void]; // returning false leaves the text for "not understood"

export const parseTripQuery = (text: string, registry: CountryEntry[], now = new Date()): TripQuery => {
  const f: Finder = { ...DEFAULT_FINDER, months: [] };
  const set = new Set<keyof Finder | 'temp'>();
  const months = new Set<number>();
  let words: [number, number] | null = null; // union of temperature words
  let bounds: [number, number] | null = null; // intersection of numbers and "not too hot"
  const narrow = (lo: number, hi: number) => { bounds = bounds ? [Math.max(bounds[0], lo), Math.min(bounds[1], hi)] : [lo, hi]; set.add('temp'); };
  const visa = new Set<VisaOk>();
  let passport: CountryEntry | undefined;

  const byName = new Map<string, CountryEntry>();
  for (const c of registry) for (const n of [c.name, ...(c.aliases ?? [])]) byName.set(n.toLowerCase(), c);
  const iso3 = new Map(registry.map((c) => [c.iso3, c]));
  for (const [k, v] of Object.entries(CODES)) if (iso3.has(v)) byName.set(k, iso3.get(v)!);
  const setPassport = (c?: CountryEntry) => {
    if (!c?.passport || passport) return false; // no visa data, or a second passport: report it
    passport = c;
  };
  const NAMES = alt([...byName.keys()]);
  const HOLDER = String.raw`passports?|citizens?|nationals?|passport holders?`;

  const rules: Rule[] = [
    // Temperatures with a unit: ranges, bounds, "around".
    [new RegExp(String.raw`(?:between\s+)?${N}(?:\s*[°º]\s*[cf]?)?\s*(?:-|–|to|and)\s*${N}${U}`, 'gi'), ([, a, b, u]) => { const x = toC(a, u), y = toC(b, u); narrow(Math.min(x, y), Math.max(x, y)); }],
    [new RegExp(String.raw`\b(?:above|over|at least|more than|warmer than|min(?:imum)?(?: of)?)\s*${N}${U}`, 'gi'), ([, n, u]) => narrow(toC(n, u), TEMP_RANGE[1])],
    [new RegExp(String.raw`\b(?:below|under|less than|cooler than|at most|max(?:imum)?(?: of)?|up to|no more than)\s*${N}${U}`, 'gi'), ([, n, u]) => narrow(TEMP_RANGE[0], toC(n, u))],
    [new RegExp(String.raw`(?:\b(?:around|about|roughly|approx(?:imately)?)\s*)?${N}${U}`, 'gi'), ([, n, u]) => narrow(toC(n, u) - 3, toC(n, u) + 3)],
    // Rain and humidity with numbers.
    [/\b(?:under|below|less than|at most|max(?:imum)?|up to)\s*(\d+)\s*mm\b(?:\s*(?:of\s+)?rain(?:fall)?\b)?/gi, ([, n]) => { f.rainMax = clamp(+n, 0, 2000); f.rainUnit = 'mm'; set.add('rainMax'); }],
    [/\b(?:under|below|less than|fewer than|at most|max(?:imum)?|up to)\s*(\d+)\s*(?:rainy|wet|rain)\s*days\b/gi, ([, n]) => { f.rainMax = clamp(+n, 0, 31); f.rainUnit = 'days'; set.add('rainMax'); }],
    [/\b(?:humidity\s+)?(?:under|below|less than|at most)\s*(\d+)\s*%(?:\s*humidity\b)?/gi, ([, n]) => { f.humidityMax = clamp(+n, 0, 100); set.add('humidityMax'); }],
    // Length of stay, read as the minimum visa-free stay.
    [/\b(?:(?:for|stay(?:ing)?(?:\s+for)?|at least|min(?:imum)?(?:\s+of)?)\s+)?(\d+|an?|one|two|three|four|five|six)[\s-]*(days?|nights?|weeks?|wks?|months?)\b/gi, ([, n, unit]) => {
      const k = unit[0].toLowerCase();
      f.minDays = clamp((COUNT[n.toLowerCase()] ?? +n) * (k === 'w' ? 7 : k === 'm' ? 30 : 1), 0, 365);
      set.add('minDays');
    }],
    [/\b(?:a\s+)?fortnight\b/gi, () => { f.minDays = 14; set.add('minDays'); }],
    // When.
    [/\b(this|next|coming)\s+month\b/gi, ([, w]) => { months.add(((now.getMonth() + (w.toLowerCase() === 'this' ? 0 : 1)) % 12) + 1); }],
    [new RegExp(String.raw`\b(?:between\s+)?(${MONTH_RE})\.?\s*(?:-|–|to|through|thru|till|until|and)\s*(${MONTH_RE})\b`, 'gi'), ([all, a, b]) => {
      if (/\band\b/i.test(all) && !/^between/i.test(all)) return false; // "Feb and March" is two months, not a range
      for (let i = monthOf(a); ; i = (i % 12) + 1) { months.add(i); if (i === monthOf(b)) break; }
    }],
    [new RegExp(String.raw`\b(${MONTH_RE})\b`, 'gi'), ([, w]) => { months.add(monthOf(w)); }],
    [/\b(?:(?:this|next|coming)\s+)?(spring|summer|autumn|fall|winter)\b/gi, ([, w]) => SEASONS[w.toLowerCase()].forEach((n) => months.add(n))],
    // Weather words. Humidity first, so "dry heat" isn't read as rain.
    [/\b(?:not\s+(?:too\s+|very\s+|so\s+)?(?:humid|muggy|sticky)|low humidity|no humidity|dry heat)\b/gi, () => { f.humidityMax = LOW_HUMIDITY; set.add('humidityMax'); }],
    [/\bnot\s+(?:too\s+|very\s+|so\s+|that\s+)?(hot|scorching|warm|balmy|cool|chilly|cold|freezing)\b/gi, ([, w]) => narrow(...NOT_TEMP[tempWord(w)])],
    [/\b(hot|scorching|warm|balmy|mild|temperate|cool|chilly|cold|freezing)\b/gi, ([, w]) => {
      const [a, b] = TEMP[tempWord(w)];
      words = words ? [Math.min(words[0], a), Math.max(words[1], b)] : [a, b];
      set.add('temp');
    }],
    [/\b(?:not\s+(?:too\s+|very\s+|so\s+)?(?:rainy|wet)|dry|sunny|sunshine|sun|no rain|little rain|without rain|rain[- ]?free)\b/gi, () => { f.rainMax = DRY_MM; f.rainUnit = 'mm'; set.add('rainMax'); }],
    [/\b(?:rainy|wet|monsoon|rain(?:fall)? (?:is )?(?:ok|okay|fine)|(?:don'?t|do not) mind (?:the |some )?rain)\b/gi, () => { f.rainMax = null; set.add('rainMax'); }],
    // Entry. Visa-free always passes: anyone fine with a visa on arrival is fine with none.
    [/\b(?:visas? on arrival|voa|arrival visas?)\b/gi, () => { visa.add('voa'); }],
    [/\b(?:e[- ]?visas?|online visas?|electronic visas?)\b/gi, () => { visa.add('evisa'); }],
    [/\b(?:visa[- ]?free|visa[- ]exempt|no visas?(?:\s+(?:needed|required))?|without (?:a )?visa|(?:don'?t|do not) need (?:a )?visas?)\b/gi, () => { visa.add('free'); }],
    // After the visa-free rule, so "no visa required" and "don't need a visa" never get here. Fine with a visa = fine with every easier entry.
    [/\b(?:any (?:kind of |type of )?visas?|visas? (?:is |are )?(?:required|needed)|needs? an? visas?|(?:happy|willing|ok|okay|fine|glad) (?:to )?(?:get|getting|apply for|applying for) an? visas?|(?:don'?t|do not) mind (?:getting |applying for )?(?:an? |the )?visas?|visas? (?:is |are )?(?:fine|ok|okay)|(?:sticker|embassy) visas?)\b/gi,
      () => { (['voa', 'evisa', 'sticker'] as const).forEach((v) => visa.add(v)); }],
    // Passport: "passport from India", "from the UK", "Japan passport", "US citizens", "Indians", "for an Indian".
    [new RegExp(String.raw`\b(?:(?:${HOLDER})\s+(?:of|from)|from)\s+(?:the\s+)?(${NAMES})(?!\w)`, 'gi'), ([, n]) => setPassport(byName.get(n.toLowerCase()))],
    [new RegExp(String.raw`\b(${NAMES})\s+(?:${HOLDER})\b`, 'gi'), ([, n]) => setPassport(byName.get(n.toLowerCase()))],
    [new RegExp(String.raw`(?<!\b(?:south|north|central|latin)\s)\b(${alt(Object.keys(DEMONYMS))})(s)?(\s+(?:${HOLDER}|people|travell?ers?))?(?!\w)`, 'gi'), ([, d, plural, holder], before) => {
      // A demonym names people only when plural, followed by "passport" etc., or after "for"/"I'm"; "Indian food" stays.
      if (!plural && !holder && !/\b(?:for|as|i'?m|i am|we'?re|we are)(?:\s+an?)?\s+$/i.test(before)) return false;
      return setPassport(iso3.get(DEMONYMS[d.toLowerCase()]));
    }],
    // Region: "Africa" in "South Africa" is the country, which the finder can't filter by.
    [new RegExp(String.raw`(?<!\bsouth\s)\b(${alt(Object.keys(REGIONS))})\b`, 'gi'), ([, r]) => {
      if (f.continent) return false;
      f.continent = REGIONS[r.toLowerCase()];
      set.add('continent');
    }],
  ];

  let rest = text.replace(/[’‘]/g, "'");
  for (const [re, fn] of rules) {
    rest = rest.replace(re, (...a: unknown[]) => {
      const m = a.slice(0, -2) as string[]; // match and groups; then offset and the whole string
      return fn(m, rest.slice(0, a[a.length - 2] as number)) === false ? m[0] : ' | ';
    });
  }

  if (months.size) { f.months = [...months].sort((a, b) => a - b); set.add('months'); }
  if (set.has('temp')) {
    const w = words ?? TEMP_RANGE, b = bounds ?? TEMP_RANGE;
    let lo = Math.max(w[0], b[0]), hi = Math.min(w[1], b[1]);
    if (lo > hi) [lo, hi] = [Math.min(b[0], b[1]), Math.max(b[0], b[1])]; // words and numbers disagree: the numbers win
    f.tempMin = clamp(lo, ...TEMP_RANGE);
    f.tempMax = clamp(hi, ...TEMP_RANGE);
  }
  if (visa.size) { f.visa = VISA_OK.filter((v) => v === 'free' || visa.has(v)); set.add('visa'); }

  const understood: string[] = [];
  if (set.has('months')) understood.push(f.months.map((n) => SHORT[n - 1]).join(', '));
  if (set.has('temp')) understood.push(`${f.tempMin}–${f.tempMax}°C`);
  if (set.has('rainMax')) understood.push(f.rainMax === null ? 'Any rain' : f.rainUnit === 'mm' ? `Rain ≤ ${f.rainMax} mm` : `≤ ${f.rainMax} rainy days`);
  if (set.has('humidityMax')) understood.push(`Humidity ≤ ${f.humidityMax}%`);
  if (passport) understood.push(`${passport.name} passport`);
  if (set.has('visa')) {
    understood.push(f.visa.includes('sticker') ? 'Any visa, including visa required'
      : f.visa.map((v) => ({ free: 'visa-free', voa: 'visa on arrival', evisa: 'eVisa', sticker: '' })[v]).join(' or ').replace(/^v/, 'V'));
  }
  if (set.has('minDays')) understood.push(`Visa-free stay ≥ ${f.minDays} days`);
  if (set.has('continent')) understood.push(CONTINENTS[f.continent!]);

  const ignored = rest.split(/[|,;.!?()]+|\s(?:and|or|but|with|plus)\s/i).map((chunk) => {
    const w = chunk.trim().split(/\s+/).filter(Boolean);
    while (w.length && FILLER.has(w[0].toLowerCase())) w.shift();
    while (w.length && FILLER.has(w[w.length - 1].toLowerCase())) w.pop();
    return w.join(' ');
  }).filter(Boolean);

  return { finder: f, passport: passport?.iso3, understood, ignored };
};
