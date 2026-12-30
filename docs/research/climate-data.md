# Climate data: ERA5 normals, regional detail and a computed best-time score

| Status | Owner | Date | Parent | Reviewers |
|---|---|---|---|---|
| **IN REVIEW** | Wanderer maintainers | 2026-12-30 | rajat19/travel#3, part of epic #1 | #2 data pipeline, #5 finder, #6 country pages |

> **Build `climate.json` from ERA5 1991–2020 normals, population-weighted per country, with admin-1 regions for the 9 largest countries. Replace `bestTime` with a 0–100 penalty score that names its reasons.** ERA5 is the only candidate that is CC BY 4.0, global and gap-free, and has every field we need. The whole file is about 60 KB gzipped.

## What you need to decide

- [ ] Use ERA5 / ERA5-Land, 1991–2020, as the single climate source. Read it from Open-Meteo's public S3 mirror, not the rate-limited API.
- [ ] Ship one population-weighted value per country, plus admin-1 regions for AU, BR, CA, CN, ID, IN, RU, US and ZA. Defer the 1° raster to #8 (3D globe).
- [ ] Adopt the penalty-based comfort score below, with labels at **best ≥ 70** and **okay ≥ 45**.
- [ ] Keep crowd and price seasonality out of the score.

<details>
<summary>Glossary: 8 terms used on this page</summary>

| Term | Meaning |
|---|---|
| Climate normal | The 30-year average for each calendar month. The current WMO standard period is 1991–2020 ([WMO climatological normals](https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals)). |
| Reanalysis | A weather model re-run over past decades with all observations fed in. It gives a gap-free global grid. |
| ERA5 / ERA5-Land | ECMWF's reanalysis: 0.25° (~25 km) hourly from 1940. ERA5-Land is a 0.1° land-only re-run from 1950 ([Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api)). |
| `era5_seamless` | Open-Meteo's model option that takes ERA5-Land temperature and dew point and ERA5 rain and sunshine. |
| Admin-1 | First-level subdivisions: states, provinces, oblasts. |
| Dew point | The temperature at which air saturates. It measures mugginess better than relative humidity, which moves with temperature. |
| IBTrACS | NOAA's global archive of tropical cyclone tracks ([IBTrACS v4.01 catalog record](https://catalog.data.gov/dataset/international-best-track-archive-for-climate-stewardship-ibtracs-project-version-4-01)). |
| WMO CLINO | Official 1991–2020 station normals that national weather services submit to the WMO ([WMO 1991-2020 normals archive (NCEI)](https://www.ncei.noaa.gov/pub/data/normals/WMO/)). |

</details>

## What each source is

| Source | What it is |
|---|---|
| [Open-Meteo Historical API](https://open-meteo.com/en/docs/historical-weather-api) | A free JSON API over ERA5, ERA5-Land and ECMWF IFS. It serves daily max/min, rain, dew point, humidity and sunshine for any lat/lon. |
| [ERA5 via Copernicus CDS](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means) | The original ERA5 grids as GRIB/netCDF downloads from the Copernicus Climate Data Store. Needs a free account and runs through a queue. |
| [WorldClim 2.1](https://www.worldclim.org/data/worldclim21.html) | Station-interpolated 1970–2000 monthly normals at 1–18 km, land only. |
| [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily) | Raw daily station records: 100,000+ stations in 180 countries. |
| [Meteostat](https://dev.meteostat.net/api) | A station-data aggregator with ready-made 1991–2020 station normals, served as an API and bulk CSV. |

## ERA5 is the only source that covers every field under an open licence

✅ fits · ⚠️ works with effort or a caveat · ❌ blocks or is missing

| Criterion | Open-Meteo API (ERA5) | ERA5 via CDS | WorldClim 2.1 | GHCN-Daily | Meteostat |
|---|---|---|---|---|---|
| Licence for a public static file | ✅ data CC BY 4.0; ⚠️ free API is non-commercial ([Open-Meteo pricing and limits](https://open-meteo.com/en/pricing)) | ✅ CC BY 4.0 ([ERA5 monthly means (CDS)](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means)) | ❌ non-commercial, no redistribution without permission ([WorldClim terms of use](https://worldclim.org/about.html)) | ✅ US government work; the readme lists no restriction ([NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)) | ✅ CC BY 4.0 now; older pages said BY-NC ([Meteostat licence](https://dev.meteostat.net/license)) |
| Covers ~199 countries evenly | ✅ global grid | ✅ global grid | ⚠️ land only | ⚠️ 180 countries, sparse in Africa and Central Asia | ⚠️ follows station density |
| Period | ✅ 1940 → now | ✅ 1940 → now | ❌ 1970–2000, about 0.5–1 °C too cool for today | ⚠️ varies by station | ✅ 1991–2020 normals |
| Day / night temperature | ✅ daily max/min | ⚠️ monthly means have no daily max/min; needs the by-hour-of-day or daily-statistics product ([ERA5 daily statistics (CDS)](https://cds.climate.copernicus.eu/datasets/derived-era5-single-levels-daily-statistics)) | ✅ | ✅ | ✅ |
| Rain | ✅ | ✅ | ✅ | ✅ | ✅ |
| Humidity | ✅ daily dew point and RH | ✅ dew point | ⚠️ vapour pressure | ❌ | ❌ not in normals |
| Sunshine | ⚠️ modelled from direct radiation; runs high (see prototype) | ⚠️ not in monthly means; derive from radiation or cloud | ❌ solar radiation only | ❌ | ⚠️ only where stations report |
| Sea-surface temperature | ❌ marine SST starts 2023; the archive returns nulls (tested 1995, 2017, 2020, 2022) | ✅ | ❌ | ❌ | ❌ |
| Access limits | ❌ 10,000 calls/day; a 30-year daily request for one point weighs ~783 calls, so ~12 points a day ([Open-Meteo pricing and limits](https://open-meteo.com/en/pricing)) | ⚠️ free account, request queue | ✅ zip download | ✅ bulk tar | ⚠️ API 500 requests/month free; bulk CSV needs no key |
| Raw volume for our needs | 437 KB JSON per point for 30 years (measured) | ~2 MB per 0.25° global field: ~4.5 GB for 6 variables × 360 months (estimate) | GeoTIFF zips per variable | one bulk tar of all stations | small |
| Verdict | **PROTOTYPE** | **FALLBACK** for grids and SST | **DROP** | **DROP** | **VALIDATE** |

Two more sources fill the gaps: NOAA OISST v2.1 for SST, and IBTrACS for cyclones. OISST publishes a 0.25° 1991–2020 monthly long-term mean that "may be used and redistributed for free" ([NOAA OISST v2.1 (PSL)](https://psl.noaa.gov/data/gridded/data.noaa.oisst.v2.highres.html)). IBTrACS is public domain ([IBTrACS v4.01 catalog record](https://catalog.data.gov/dataset/international-best-track-archive-for-climate-stewardship-ibtracs-project-version-4-01)). CRU TS 4.09 (UK Open Government Licence, 0.5° monthly Tmax/Tmin/rain/vapour/cloud) is a credible station-based backup if ERA5 biases prove too large ([CRU TS 4.09](https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/)).

## Read ERA5 from Open-Meteo's S3 mirror, not the API

Open-Meteo publishes its ERA5 and ERA5-Land archive on AWS Open Data as `s3://openmeteo`: CC BY 4.0, no account, no rate limit ([Open-Meteo on AWS Open Data](https://registry.opendata.aws/open-meteo/)). Historical data is chunked by year (`year_2010.om`). Reading one location costs about 16 KiB of range requests, and readers exist for Python (`omfiles`) and TypeScript (WASM) ([open-meteo/open-data README](https://github.com/open-meteo/open-data)). That gives the prototype's numbers at production scale without the CDS queue or GRIB tooling.

- **Same data as the prototype.** The API and the mirror hold the same ERA5 runs, so prototype results carry over.
- **Point-based fits the granularity choice.** Population-weighted countries and admin-1 regions both reduce to ~900 points. Reading 30 years × 8 variables for 900 points is roughly 3–4 GB of range reads (estimate). That is an overnight job, run once a decade.
- **Pin `era5_seamless`, never `best_match`.** At Kochi, `best_match` returned ECMWF IFS values for 2020 but ERA5-Land values for 2012. A normal built on it silently mixes two models.
- **Use ERA5-Land for coastal cities.** On 2020-01-01 at Kochi, ERA5 (0.25°) gave a 34.3 °C high and ERA5-Land (0.1°) gave 29.7 °C. The coarse cell reaches inland.
- **Validate against WMO CLINO, not an LLM.** NCEI publishes 1991–2020 station normals for 6,600+ stations in 141 countries ([WMO 1991-2020 normals archive (NCEI)](https://www.ncei.noaa.gov/pub/data/normals/WMO/)). A capital-city diff against CLINO replaces the Ollama check in `scripts/validate_data.ts`.

## Population-weight every country and add admin-1 for 9 countries

A centroid describes almost nobody. Brazil's centroid sits in Mato Grosso, Russia's in Siberia, Australia's in the outback. Weighting by population lands on the places people actually visit.

| Option | What it is | Payload for 199 countries | Verdict |
|---|---|---|---|
| Centroid / area average | One point at the geographic centre, or an area mean | 24 KB gzip | ❌ misleading for big countries (see Brazil below) |
| Population-weighted points | Mean of the 3–5 largest cities, weighted by population, from [Natural Earth populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) (public domain) | same, 24 KB gzip | ✅ **RECOMMENDED** default |
| Admin-1 regions | Per-state values for the 9 countries in [Natural Earth 50m admin-1](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/) | +35 KB data, +278 KB geometry (measured, GeoJSON at 0.01°) | ✅ **RECOMMENDED**, lazy-loaded on zoom |
| 1° raster heatmap | A 360 × 180 grid drawn on canvas/WebGL | score only: 64,800 cells × 12 months = 778 KB raw as uint8; all 10 fields ≈ 7.8 MB raw (arithmetic) | ⚠️ **NOT NOW**; fits #8's globe |

The 50m admin-1 file has 294 regions in exactly the countries that need them: AU 9, BR 27, CA 13, CN 31, ID 33, IN 36, RU 85, US 51, ZA 9 (counted from the file) ([Natural Earth 50m admin-1](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/)). Its `iso_3166_2` field (`IN-DL`, `US-CA`) is the join key, so geometry and climate data link without a lookup table. The 10m file has 4,500+ regions worldwide if more countries need splitting later ([Natural Earth 10m admin-1](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/)). Natural Earth is public domain ([Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/)).

## The comfort score subtracts named penalties from 100

Each factor subtracts points; the score is `100 − Σ penalties`, clamped to 0–100. Penalties are additive, so one bad factor can sink a month. The UI can show the reasons ("heat −70") instead of LLM prose.

| Factor | Input | Penalty | Cap | Why this shape |
|---|---|---|---|---|
| Cold | average daytime high | 4.5 per °C below 20 °C | 70 | A 12 °C city break scores okay; 5 °C scores avoid |
| Heat | average daytime high | 8 per °C above 30 °C | 70 | Tropical "best" months run 31–32 °C; 40 °C is unsafe |
| Rain | mm per month | 0.19 per mm above 60 mm | 45 | 300 mm (a monsoon month) hits the cap |
| Humidity | dew point | 4 per °C above 18 °C | 25 | Dew point stays meaningful when temperature changes |
| Darkness | sunshine hours per day | 5 per hour below 6 h | 25 | Covers polar winter and grey seasons |
| Storms | share of 1991–2020 years with a ≥ 34 kt storm within 300 km that month | 60 × share | 30 | Computed from IBTrACS, not hand-listed |
| **Label** | | **best ≥ 70 · okay ≥ 45 · avoid < 45** | | |

- **A weighted average fails the obvious cases.** Delhi in May has a 39.5 °C high but almost no rain (16 mm), low humidity and full sun. A 40/25/15/20 weighted mean still rates it 60, "okay". Penalties rate it 30, "avoid".
- **Monsoon needs no separate flag.** It is the rain penalty. A second monsoon penalty would count the same rain twice.
- **Crowd and price stay out.** The only open monthly source is Eurostat's nights-in-accommodation table, which covers Europe only ([Eurostat tour_occ_nim](https://ec.europa.eu/eurostat/databrowser/product/page/TOUR_OCC_NIM)). No open global source of monthly arrivals or fares exists. Crowds are a separate axis from comfort, so they can become a Europe-only badge later.
- **Personalisation is a parameter, not a new dataset.** All knobs live in one `SCORE` object. #5 can offer "beach" (warmer band) or "skiing" profiles by recomputing in the browser from the stored normals.

## The prototype matches the hand labels in 60 of 84 months and shows why big countries need regions

`scripts/research/climate_prototype.ts` pulls ERA5 `era5_seamless` daily data for 16 cities (2011–2020, cached, inside the free API limits). It also streams IBTrACS for cyclone frequency, scores every month and diffs against `public/data/countries_old.json` ([climate_prototype.ts](../../scripts/research/climate_prototype.ts) · [countries_old.json](../../public/data/countries_old.json)).

| Place | Points (rough metro weights) | Labels agree | Mean \|Δ\| day high | Mean \|Δ\| night low | Rain vs hand data |
|---|---|---|---|---|---|
| India north | Delhi | 11/12 | 1.2 °C | 0.9 °C | 1.0× |
| India south | Kochi | 11/12 | 1.6 °C | 0.5 °C | 1.4× |
| India | Delhi, Mumbai, Kolkata, Bengaluru, Kochi | 10/12 | 1.8 °C | 1.3 °C | 1.2× |
| Japan | Tokyo, Osaka | 6/12 | 1.5 °C | 0.9 °C | 1.0× |
| Brazil | São Paulo, Rio de Janeiro, Brasília | 7/12 | 1.1 °C | 0.8 °C | 1.1× |
| Brazil, centroid only | −14.2, −51.9 (Mato Grosso) | 9/12 | **5.1 °C** | **4.8 °C** | 1.1× |
| Norway | Oslo, Bergen | 10/12 | 1.3 °C | 1.4 °C | **1.9×** |
| Thailand | Bangkok, Chiang Mai, Phuket | 5/12 | 1.6 °C | 1.3 °C | 0.9× |

- **Temperatures match the hand data within 1–2 °C** for every population-weighted place. The score, not the numbers, is where the old data was weakest.
- **India's north and south run on different calendars.** Delhi climbs from a 20 °C high in January to 39.5 °C in May. Kochi stays at 27–32 °C but takes 523 mm of rain in June. Each matches its hand-written region in 11 of 12 months, so one all-India row hides both.
- **A centroid puts Brazil 5 °C off.** The Mato Grosso centroid gives a 36.5 °C September high against 27 °C in the hand data. The São Paulo / Rio / Brasília mix lands within 1.1 °C.
- **Japan's misses are typhoons the hand labels ignore.** Tokyo and Osaka see a ≥ 34 kt storm within 300 km in 31–62% of Julys to Septembers (IBTrACS 1991–2020). That drops those months to "avoid". Halving the storm knob puts them back to "okay", so it is the first knob to tune.
- **Thailand's misses trade heat against rain.** The hand labels punish the June–August showers but ignore 34 °C April–May highs with 23–24 °C dew points. The score does the reverse.
- **Some "best" months are events, not weather.** Japan's March "best" is cherry blossom. That belongs to the seasonal phenomena layer (#10), not to comfort.
- **Rain and sunshine need validation before launch.** Norway's rain is 1.9× the hand values, because Bergen is wet and ERA5 may run high on that coast. Modelled sunshine looks high for monsoon months: 6.3 h/day at Kochi in July. WMO CLINO reports station rain and sunshine, so the validation script covers both.

## `climate.json` keeps arrays per field and keys regions by ISO 3166-2

```jsonc
// public/data/v1/climate.json
{
  "version": 1,
  "period": "1991-2020",
  "attribution": "Contains modified Copernicus Climate Change Service information (ERA5, CC BY 4.0) via Open-Meteo; NOAA OISST v2.1; NOAA IBTrACS v04r01",
  "scoring": { "version": 1, "best": 70, "okay": 45 },
  "units": { "tmax": "°C", "tmin": "°C", "precip": "mm/month", "wetDays": "days ≥ 1 mm", "rh": "%", "dew": "°C", "sun": "h/day", "sst": "°C", "storm": "share of years", "score": "0-100" },
  "countries": {
    "IN": {                                  // ISO alpha-2, same as CountryData.code
      "tmax":    [25, 27, 31, 34, 35, 33, 30, 30, 30, 30, 29, 26],   // index 0 = January
      "tmin":    [13, 15, 19, 23, 25, 26, 25, 25, 24, 22, 18, 15],
      "precip":  [17, 21, 21, 32, 56, 203, 335, 300, 203, 73, 25, 11],
      "wetDays": [ ... ], "rh": [ ... ], "dew": [ ... ],
      "sun":     [ ... ],                   // 0.1 h precision
      "sst":     [ ... ],                   // omitted for landlocked countries
      "storm":   [ ... ],                   // 0.01 precision
      "score":   [100, 100, 93, 66, 50, 26, 29, 32, 51, 83, 96, 98],  // default profile; label via "scoring"
      "regions": {
        "IN-DL": { "name": "Delhi", "tmax": [20, 23, 29, 35, 39, 39, 33, 32, 32, 32, 27, 22], "...": "same fields" }   // Natural Earth iso_3166_2
      }
    }
  }
}
```

- **Arrays per field, not objects per month.** That is 467 B per country against 1,686 B in `countries_old.json`, while carrying 10 fields instead of 4. A weather-twin distance becomes a loop over arrays.
- **Integers except `sun` and `storm`.** Display needs no decimals, and ±0.5 °C is noise against model bias.
- **One file while it stays under ~100 KB gzip.** A full-size synthetic file measures 93 KB raw / 24 KB gzip for 199 countries, and 236 KB / 59 KB with all 294 regions. Regions need no separate file yet.
- **The current UI keeps working through an adapter.** `monthlyData[m] = { avgDayTemp: tmax[i], avgNightTemp: tmin[i], rainfall: precip[i], bestTime: label(score[i]) }` lives in #2's loader.

## Next steps

- [ ] #2: add the `climate.json` v1 shape and the `MonthData` adapter to the static pipeline.
- [ ] Spike, 1 day: read 1991–2020 for the 16 prototype cities from `s3://openmeteo` and confirm parity with the API.
- [ ] Build the ~900-point list from Natural Earth populated places and 50m admin-1.
- [ ] Write `scripts/validate_climate.ts` against WMO CLINO and retire the Ollama check.
- [ ] Move `comfort()` into `src/lib/comfort.ts` with one test file when #5 starts.

## Open questions

| Question | Who can answer | Status |
|---|---|---|
| Does the `.om` mirror carry sunshine and daily max/min, or must the build aggregate hourly data itself? | S3 spike | **OPEN** |
| Is ERA5's modelled sunshine close enough, or do we need CLINO-based bias correction? | CLINO validation | **OPEN** |
| Default profile knobs: one "sightseeing" profile, or ship "beach" too? | #5 finder | **OPEN** |
| Where does the CC BY attribution line go in the UI? | #4 design | **OPEN** |

<details>
<summary>Full prototype output: 8 places × 12 months, with penalties</summary>

Columns: ERA5 value, then (hand data); `*` marks a label disagreement. Run on 2026-12-30.

```text
== India north (Delhi) [Delhi]  ERA5 2011-2020 vs countries_old.json region "Northern Plains"
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   19.7 (21)    7.9  (7)       36  (15)    3    8  73  9.3  0.00     98  best  (best)     
Feb   23.1 (24)   10.6 (10)       38  (20)    4   10  68  9.9  0.00    100  best  (best)     
Mar   28.7 (30)   14.9 (16)       33  (15)    5   12  58   11  0.00    100  best  (best)     
Apr   35.5 (36)   20.6 (22)       18  (10)    4   12  40 11.9  0.00     56  okay  (okay)     heat -44
May   39.5 (41)   25.1 (27)       16  (15)    5   13  35 12.6  0.00     30  avoid (avoid)    heat -70
Jun   38.5 (39)   28.1 (29)       46  (85)    8   20  51 12.1  0.00     22  avoid (avoid)    heat -68, humid -9
Jul   33.5 (35)   26.6 (27)      198 (200)   20   25  76  9.1  0.00     21  avoid (avoid)    heat -28, rain -26, humid -25
Aug   32.1 (34)   25.9 (26)      190 (180)   21   25  81  8.4  0.00     34  avoid (avoid)    humid -25, rain -25, heat -16
Sep   32.4 (34)   24.4 (24)       84 (120)   10   23  75 10.3  0.00     57  okay  (avoid)  * heat -19, humid -19
Oct   31.9 (33)   19.5 (19)        7  (25)    2   16  61 10.7  0.00     85  best  (best)     heat -15
Nov   27.3 (28)   14.4 (13)        6   (5)    1   12  60   10  0.00    100  best  (best)     
Dec     22 (23)    9.4  (8)        6  (10)    1    8  67  9.4  0.00    100  best  (best)     

== India south (Kochi) [Kochi]  ERA5 2011-2020 vs countries_old.json region "Southern Coast"
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   29.9 (30)   23.3 (23)        8  (25)    1   22  75 10.9  0.00     86  best  (best)     humid -14
Feb     31 (31)   24.2 (24)       10  (20)    3   22  74 11.1  0.00     76  best  (best)     humid -16, heat -8
Mar   31.6 (33)   25.5 (26)       37  (35)    8   23  76 11.2  0.00     65  okay  (okay)     humid -22, heat -13
Apr   31.4 (34)     26 (27)      110  (85)   17   24  80 10.6  0.00     55  okay  (avoid)  * humid -25, heat -11, rain -9
May     30 (33)   25.8 (27)      273 (180)   27   25  85  8.5  0.00     34  avoid (avoid)    rain -40, humid -25
Jun   27.7 (30)   24.8 (25)      523 (350)   30   24  90    6  0.03     29  avoid (avoid)    rain -45, humid -24
Jul   27.4 (29)   24.3 (24)      408 (280)   30   24  89  6.3  0.00     33  avoid (avoid)    rain -45, humid -22
Aug   27.2 (29)   24.2 (24)      434 (220)   29   23  89  6.1  0.00     33  avoid (avoid)    rain -45, humid -22
Sep   27.8 (30)   24.2 (24)      298 (180)   26   24  88  7.6  0.00     33  avoid (avoid)    rain -45, humid -22
Oct   28.5 (31)   24.3 (24)      262 (220)   25   24  87  8.3  0.03     37  avoid (avoid)    rain -38, humid -22
Nov     29 (30)   24.2 (23)      132 (140)   14   23  84  9.2  0.13     57  okay  (okay)     humid -22, rain -14, storm -8
Dec   29.4 (30)   23.8 (23)       44  (45)    6   23  80  9.9  0.07     78  best  (best)     humid -18

== India, pop-weighted [Delhi, Kochi, Mumbai, Kolkata, Bengaluru]  ERA5 2011-2020 vs countries_old.json
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   24.5 (25)   13.2 (12)       17  (15)    2   12  68  9.9  0.00    100  best  (best)     
Feb   27.2 (28)   15.3 (15)       21  (10)    2   13  64 10.5  0.00    100  best  (best)     
Mar   30.9 (33)   18.8 (20)       21  (15)    3   15  60 11.2  0.00     93  best  (best)     heat -7
Apr   34.2 (37)   22.6 (25)       32  (20)    5   17  57 11.7  0.01     66  okay  (okay)     heat -34
May   35.4 (40)   25.2 (28)       56  (35)    8   19  59 11.8  0.03     50  okay  (okay)     heat -43
Jun   33.3 (35)   26.2 (26)      203 (165)   17   22  70  9.9  0.05     26  avoid (avoid)    rain -27, heat -26, humid -18
Jul   30.3 (32)   25.2 (24)      335 (290)   25   24  82  7.6  0.01     29  avoid (avoid)    rain -45, humid -23
Aug   29.6 (31)   24.7 (24)      300 (265)   25   24  84  7.6  0.00     32  avoid (avoid)    rain -45, humid -23
Sep   30.1 (32)   23.9 (23)      203 (155)   18   23  81  9.1  0.02     51  okay  (avoid)  * rain -27, humid -20
Oct   30.5 (33)   21.6 (20)       73  (45)    9   20  73  9.9  0.05     83  best  (okay)   * humid -7
Nov   28.5 (30)     18 (16)       25  (15)    3   16  67  9.9  0.07     96  best  (best)     
Dec   25.6 (26)   14.7 (13)       11  (10)    2   13  68  9.6  0.03     98  best  (best)     

== Japan, pop-weighted [Tokyo, Osaka]  ERA5 2011-2020 vs countries_old.json
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan    8.3 (10)   -0.1  (2)       55  (55)    5   -1  70  8.1  0.00     47  okay  (okay)     cold -53
Feb    9.2 (11)    0.6  (2)       71  (60)    8   -1  71    8  0.00     49  okay  (okay)     cold -49
Mar     13 (14)    3.8  (5)      108 (120)   11    3  71  8.5  0.00     60  okay  (best)   * cold -31, rain -9
Apr   17.6 (20)    8.7 (10)      116 (125)   11    8  72  9.1  0.00     79  best  (best)     rain -11, cold -11
May   22.9 (24)   14.3 (15)      118 (140)   10   13  74  9.6  0.01     88  best  (best)     rain -11
Jun   25.4 (27)   18.5 (19)      174 (165)   13   18  79    8  0.14     70  best  (okay)   * rain -22, storm -9
Jul   28.9 (31)   22.8 (23)      174 (155)   14   22  82  8.6  0.31     43  avoid (okay)   * rain -22, storm -19, humid -17
Aug   30.7 (32)   24.2 (24)      114 (145)   11   23  79 10.2  0.39     41  avoid (okay)   * storm -23, humid -20, rain -10, heat -6
Sep   26.7 (28)   20.3 (20)      190 (210)   14   19  80  8.2  0.62     40  avoid (okay)   * storm -30, rain -25, humid -6
Oct   21.2 (22)   14.4 (14)      202 (165)   12   14  78  7.3  0.30     55  okay  (best)   * rain -27, storm -18
Nov   15.9 (17)    8.3  (9)       92  (95)   10    8  77  7.3  0.00     75  best  (best)     cold -19, rain -6
Dec   10.4 (12)    2.6  (4)       63  (50)    7    2  73  7.4  0.00     56  okay  (okay)     cold -43

== Brazil, pop-weighted [Sao Paulo, Rio de Janeiro, Brasilia]  ERA5 2011-2020 vs countries_old.json
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   28.6 (30)   20.9 (22)      212 (180)   21   20  80  9.8  0.00     62  okay  (okay)     rain -29, humid -9
Feb   28.7 (30)   20.9 (22)      162 (160)   17   20  80  9.9  0.00     72  best  (okay)   * rain -19, humid -9
Mar   27.1 (29)   20.1 (21)      173 (140)   20   20  84  9.4  0.00     71  best  (okay)   * rain -22, humid -7
Apr     26 (27)   18.6 (19)       79  (90)   11   18  82  9.4  0.00     95  best  (best)     
May   23.9 (25)   16.1 (16)       50  (50)    8   16  81  8.7  0.00    100  best  (best)     
Jun   23.5 (23)   15.2 (14)       51  (25)    6   15  79  8.3  0.00    100  best  (best)     
Jul   23.4 (23)   14.2 (13)       38  (20)    5   13  76  8.8  0.00    100  best  (best)     
Aug   24.5 (25)   14.7 (15)       39  (25)    6   13  73  9.1  0.00    100  best  (best)     
Sep   26.7 (27)   16.7 (17)       65  (50)    7   15  72  9.5  0.00     99  best  (best)     
Oct   27.2 (28)   18.1 (19)       93 (110)   13   17  76  9.5  0.00     94  best  (okay)   * rain -6
Nov     26 (29)   18.3 (20)      174 (150)   17   18  81  9.1  0.00     78  best  (okay)   * rain -22
Dec     28 (29)   20.2 (21)      171 (180)   20   20  80   10  0.00     72  best  (okay)   * rain -21, humid -7

== Brazil, centroid only [centroid]  ERA5 2011-2020 vs countries_old.json
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   30.4 (30)   23.2 (22)      235 (180)   24   23  81  9.2  0.00     45  okay  (okay)     rain -33, humid -18
Feb   30.6 (30)   23.2 (22)      196 (160)   21   23  81  9.6  0.00     51  okay  (okay)     rain -26, humid -19
Mar   30.5 (29)   23.2 (21)      194 (140)   23   23  82  9.6  0.00     51  okay  (okay)     rain -25, humid -19
Apr     31 (27)     23 (19)       89  (90)   14   22  77 10.3  0.00     71  best  (best)     humid -16, heat -8, rain -5
May   31.8 (25)   22.3 (16)       13  (50)    2   18  62 10.6  0.00     84  best  (best)     heat -14
Jun     32 (23)   21.6 (14)        1  (25)    0   16  54 10.5  0.00     84  best  (best)     heat -16
Jul   32.4 (23)   20.9 (13)        0  (20)    0   13  45 10.7  0.00     81  best  (best)     heat -19
Aug   34.7 (25)   22.6 (15)        1  (25)    0   12  37 10.9  0.00     63  okay  (best)   * heat -37
Sep   36.5 (27)   24.8 (17)        7  (50)    2   14  39 11.1  0.00     48  okay  (best)   * heat -52
Oct   34.1 (28)   24.6 (19)      104 (110)   14   20  62 10.5  0.00     50  okay  (okay)     heat -33, rain -8, humid -8
Nov     31 (29)   23.5 (20)      180 (150)   22   22  78  9.8  0.00     52  okay  (okay)     rain -23, humid -17, heat -8
Dec   30.9 (29)   23.4 (21)      222 (180)   22   23  79  9.5  0.00     44  avoid (okay)   * rain -31, humid -18, heat -7

== Norway, pop-weighted [Oslo, Bergen]  ERA5 2011-2020 vs countries_old.json
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   -0.2 (-2)   -4.7 (-7)      124  (65)   14   -4  86  2.3  0.00      0  avoid (avoid)    cold -70, dark -19, rain -12
Feb    1.3 (-1)   -3.9 (-6)      106  (50)   12   -3  85  4.2  0.00     12  avoid (avoid)    cold -70, dark -9, rain -9
Mar      5  (3)   -1.8 (-3)       92  (55)   11   -2  80  7.1  0.00     26  avoid (avoid)    cold -68, rain -6
Apr   10.1  (8)    1.5  (1)       76  (45)   10    1  74 10.2  0.00     52  okay  (okay)     cold -44
May     15 (15)    6.6  (7)       99  (50)   14    6  73 11.6  0.00     70  best  (okay)   * cold -22, rain -7
Jun   18.6 (19)   10.9 (11)      111  (70)   14   10  74 12.5  0.00     84  best  (best)     rain -10, cold -6
Jul   20.5 (22)   13.3 (13)      118  (80)   15   12  76 12.3  0.00     89  best  (best)     rain -11
Aug     19 (20)   12.5 (12)      150  (85)   17   12  82   10  0.00     78  best  (best)     rain -17
Sep   15.6 (15)    9.7  (8)      161  (80)   14   10  83  7.3  0.00     61  okay  (okay)     cold -20, rain -19
Oct    9.9  (9)    5.2  (3)      156  (85)   14    5  87  4.6  0.01     29  avoid (okay)   * cold -46, rain -18, dark -7
Nov    5.3  (4)    1.8 (-1)      146  (75)   14    2  90  2.2  0.00      0  avoid (avoid)    cold -66, dark -19, rain -16
Dec    2.2  (0)   -1.9 (-5)      159  (70)   16   -1  90  1.4  0.00      0  avoid (avoid)    cold -70, dark -23, rain -19

== Thailand, pop-weighted [Bangkok, Chiang Mai, Phuket]  ERA5 2011-2020 vs countries_old.json
mon   day (old)  night (old)  rain mm (old)  wet  dew  rh  sun  storm  score  label (old)    penalties
Jan   30.2 (32)   21.4 (21)       25  (10)    4   19  69 10.1  0.00     95  best  (best)     
Feb   31.8 (34)     23 (23)       12  (15)    3   20  68 10.8  0.00     77  best  (best)     heat -14, humid -9
Mar   33.3 (36)     25 (25)       42  (35)    6   22  70 10.9  0.00     58  okay  (okay)     heat -26, humid -16
Apr   34.5 (37)   26.3 (26)       61  (85)    9   23  69 11.1  0.00     44  avoid (okay)   * heat -36, humid -20
May   33.9 (35)   26.7 (25)      115 (180)   18   24  73 10.6  0.00     34  avoid (okay)   * heat -31, humid -24, rain -10
Jun   32.1 (33)   25.9 (24)      128 (145)   21   24  77  9.5  0.00     47  okay  (avoid)  * humid -24, heat -17, rain -13
Jul   31.4 (33)   25.5 (24)      142 (165)   23   24  78  8.6  0.00     51  okay  (avoid)  * humid -23, rain -16, heat -11
Aug   31.1 (33)   25.3 (24)      156 (195)   23   24  80  8.2  0.00     51  okay  (avoid)  * humid -23, rain -18, heat -9
Sep   30.7 (32)   24.9 (23)      265 (245)   24   24  83  8.3  0.00     31  avoid (avoid)    rain -39, humid -24, heat -6
Oct   30.4 (32)   24.1 (22)      201 (165)   19   23  83  9.2  0.00     49  okay  (avoid)  * rain -27, humid -22
Nov   30.8 (31)   23.4 (21)       58  (45)    9   22  75  9.8  0.03     77  best  (okay)   * humid -15, heat -7
Dec     30 (31)   21.5 (20)       16  (15)    2   18  66   10  0.00     98  best  (best)     

== Summary (labels: computed vs hand/LLM bestTime; deltas vs countries_old.json)
place                      agree  |dDay|  |dNight|  rain new/old
India north (Delhi)        11/12     1.2      0.9       1x
India south (Kochi)        11/12     1.6      0.5     1.4x
India, pop-weighted        10/12     1.8      1.3     1.2x
Japan, pop-weighted         6/12     1.5      0.9       1x
Brazil, pop-weighted        7/12     1.1      0.8     1.1x
Brazil, centroid only       9/12     5.1      4.8     1.1x
Norway, pop-weighted       10/12     1.3      1.4     1.9x
Thailand, pop-weighted      5/12     1.6      1.3     0.9x
```

</details>

<details>
<summary>Method and caveats</summary>

- The prototype uses 2011–2020, not 1991–2020, because a 30-year daily request weighs ~783 Open-Meteo calls, above the 600/minute free cap. Production uses the full period from the S3 mirror.
- City population weights are rough metro figures hard-coded in the script. Production takes `pop_max` from Natural Earth.
- Storm share counts 6-hourly IBTrACS fixes at ≥ 34 kt (WMO or USA wind, whichever is higher) within 300 km of each city, 1991–2020.
- The prototype skips SST. NOAA's PSL THREDDS server did not respond from the build sandbox. Production reads the OISST 1991–2020 long-term mean.
- Payload sizes: the prototype writes a v1 sample (5 countries + 2 regions: 3,053 B raw). Its entries were replicated with ±2 jitter to 199 countries and 294 regions, plus an SST array, then minified and gzipped at level 9.

</details>

<details>
<summary>Sources</summary>

Facts were checked against these sources on 2026-12-30. Verdicts, estimates and score knobs are this page's assessment.

- [WMO climatological normals](https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals)
- [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api)
- [IBTrACS v4.01 catalog record](https://catalog.data.gov/dataset/international-best-track-archive-for-climate-stewardship-ibtracs-project-version-4-01)
- [WMO 1991-2020 normals archive (NCEI)](https://www.ncei.noaa.gov/pub/data/normals/WMO/)
- [Open-Meteo pricing and limits](https://open-meteo.com/en/pricing)
- [ERA5 monthly means (CDS)](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means)
- [WorldClim terms of use](https://worldclim.org/about.html)
- [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)
- [Meteostat licence](https://dev.meteostat.net/license)
- [ERA5 daily statistics (CDS)](https://cds.climate.copernicus.eu/datasets/derived-era5-single-levels-daily-statistics)
- [NOAA OISST v2.1 (PSL)](https://psl.noaa.gov/data/gridded/data.noaa.oisst.v2.highres.html)
- [CRU TS 4.09](https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/)
- [Open-Meteo on AWS Open Data](https://registry.opendata.aws/open-meteo/)
- [open-meteo/open-data README](https://github.com/open-meteo/open-data)
- [Natural Earth 50m admin-1](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/)
- [Natural Earth 10m admin-1](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/)
- [Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/)
- [Eurostat tour_occ_nim](https://ec.europa.eu/eurostat/databrowser/product/page/TOUR_OCC_NIM)
- [climate_prototype.ts](../../scripts/research/climate_prototype.ts)
- [countries_old.json](../../public/data/countries_old.json)

</details>
