# Climate data: 1991–2020 normals for every country and a computed best-time score

| Status | Owner | Date | Parent | Reviewers |
|---|---|---|---|---|
| **SHIPPED** (stacked on PR #12) | Wanderer maintainers | 2026-12-30 | rajat19/travel#3, part of epic #1 | #2 data pipeline, #5 finder, #6 country pages |

> **`data/climate.json` now holds computed 1991–2020 monthly normals for 234 of the 237 countries, with a 0–100 comfort score that sets `bestTime`. It replaces the Firestore export, where 78 of 195 countries were off by more than 5 °C on average.** `npm run build:climate` rebuilds it in 42 seconds from redistributable sources: CRU TS station grids, NOAA sea temperature and NOAA cyclone tracks. PR #12's `build_data.ts` validates it and ships it as `public/data/v1/climate.json`, 56 KB gzipped.

## What you need to decide

- [ ] Accept CRU TS 4.09 (land), ERSST v5 (sea) and IBTrACS (storms) as the climate sources.
- [ ] Accept the comfort score knobs and labels: **best ≥ 70**, **okay ≥ 45**, else **avoid**.
- [ ] Merge PR #12 first, then this PR. It writes #12's own `data/climate.json` schema, so the UI needs no changes.
- [ ] Keep crowd and price seasonality out of the score.

<details>
<summary>Glossary: 8 terms used on this page</summary>

| Term | Meaning |
|---|---|
| Climate normal | The 30-year average for each calendar month. The current WMO standard period is 1991–2020 ([WMO climatological normals](https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals)). |
| CRU TS | The University of East Anglia's monthly 0.5° (~55 km) land grid, interpolated from weather-station records ([CRU TS 4.09](https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/)). |
| ERSST | NOAA's Extended Reconstructed Sea Surface Temperature, a monthly 2° ocean grid ([NOAA ERSST v5 ASCII files](https://www.ncei.noaa.gov/pub/data/cmb/ersst/v5/ascii/)). |
| IBTrACS | NOAA's global archive of tropical cyclone tracks ([IBTrACS v4.01 catalog record](https://catalog.data.gov/dataset/international-best-track-archive-for-climate-stewardship-ibtracs-project-version-4-01)). |
| Reanalysis / ERA5 | A weather model re-run over past decades with all observations fed in. ERA5 is ECMWF's, at 0.25° hourly from 1940 ([Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api)). |
| Admin-1 | First-level subdivisions: states, provinces, oblasts. |
| Dew point | The temperature at which air saturates. It measures mugginess better than relative humidity, which moves with temperature. |
| WMO CLINO | Official 1991–2020 station normals that national weather services submit to the WMO ([WMO 1991-2020 normals archive (NCEI)](https://www.ncei.noaa.gov/pub/data/normals/WMO/)). |

</details>

## The data covers 234 of 237 countries

| What | Value |
|---|---|
| `data/climate.json` | 234 countries in `data/countries.json`. Kosovo, Somaliland and Northern Cyprus map to XK, SO and CY. 16 small territories with no Natural Earth town use the registry centroid. Antarctica, Pitcairn and St Helena have no land cell within ~1.5°. |
| Tooltip regions | The 6 hand-placed regions (India 2, US 4) keep their names and points, with months recomputed at those points. |
| `data/climate_regions.json` | 294 admin-1 regions: AU 9, BR 27, CA 13, CN 31, ID 33, IN 36, RU 85, US 51, ZA 9, keyed by ISO 3166-2. The UI does not read it yet (#6). |
| Fields per month | The five the UI reads today (`avgDayTemp`, `avgNightTemp`, `rainfall`, `description`, `bestTime`), plus optional `wetDays`, `humidity`, `dewPoint`, `sunshine`, `seaTemp`, `stormRisk` and `score` |
| Sea temperature | Present where sea lies within 250 km of the population; absent inland |
| Size on the site | 570 KB minified, 56 KB gzip (measured from the `build_data.ts` output) |
| Rebuild | `npm run build:climate`. The first run downloads ~420 MB into the OS temp dir; cached runs take 42 s and are byte-identical |

## CRU TS ships now: open licence, station-based, plain-text files

✅ fits · ⚠️ works with effort or a caveat · ❌ blocks or is missing

| Criterion | CRU TS 4.09 | ERA5 (CDS or Open-Meteo S3) | Open-Meteo API | WorldClim 2.1 | GHCN-Daily | Meteostat |
|---|---|---|---|---|---|---|
| Licence for a public static file | ✅ UK Open Government Licence; attribution required ([CRU TS 4.09](https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/)) | ✅ CC BY 4.0 ([ERA5 monthly means (CDS)](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means)) | ✅ data CC BY 4.0; ⚠️ free API is non-commercial ([Open-Meteo pricing and limits](https://open-meteo.com/en/pricing)) | ❌ non-commercial, no redistribution without permission ([WorldClim terms of use](https://worldclim.org/about.html)) | ✅ US government work; the readme lists no restriction ([NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)) | ✅ CC BY 4.0 now; older pages said BY-NC ([Meteostat licence](https://dev.meteostat.net/license)) |
| Covers ~199 countries evenly | ✅ every 0.5° land cell | ✅ global grid | ✅ global grid | ⚠️ land only | ⚠️ 180 countries, sparse in Africa | ⚠️ follows station density |
| Period | ✅ 1901–2024 monthly | ✅ 1940 → now | ✅ 1940 → now | ❌ 1970–2000 | ⚠️ varies by station | ✅ 1991–2020 normals |
| Day / night temperature | ✅ mean daily max/min | ⚠️ daily max/min needs hourly data or a derived product ([ERA5 daily statistics (CDS)](https://cds.climate.copernicus.eu/datasets/derived-era5-single-levels-daily-statistics)) | ✅ | ✅ | ✅ | ✅ |
| Rain | ✅ plus wet-day counts | ✅ | ✅ | ✅ | ✅ | ✅ |
| Humidity | ✅ vapour pressure | ✅ dew point | ✅ | ⚠️ vapour pressure | ❌ | ❌ |
| Sunshine | ⚠️ cloud cover only; fitted to station sunshine | ⚠️ derived from radiation | ⚠️ modelled; ran high in a 2011–2020 test | ❌ | ❌ | ⚠️ where stations report |
| Sea temperature | ❌ land only, so ERSST fills it | ✅ | ❌ marine SST starts 2023 | ❌ | ❌ | ❌ |
| Access | ✅ gzipped ASCII over HTTPS, no account | ⚠️ CDS needs an account and a queue; the S3 mirror needs the `omfiles` reader | ❌ 10,000 calls/day; one 30-year point weighs ~783 calls ([Open-Meteo pricing and limits](https://open-meteo.com/en/pricing)) | ✅ zip download | ✅ bulk tar | ✅ bulk CSV |
| Verdict | **SHIPPED** | **UPGRADE PATH** | **SPOT CHECKS** | **DROP** | **DROP** | **CALIBRATION** |

- **Station-based normals match what weather services publish.** CRU interpolates station records, so values can be checked against WMO CLINO station normals directly.
- **The build needs nothing beyond Node.** CRU and ERSST ship as gzipped fixed-width text. IBTrACS and Natural Earth are CSV and GeoJSON.
- **The cost is resolution.** A 0.5° cell is ~55 km, so coasts and mountains are smoothed. Each city takes its nearest land cell with data.
- **ERA5 stays the upgrade path.** Open-Meteo mirrors ERA5 on AWS as `s3://openmeteo` (CC BY 4.0, no account, no rate limit) ([Open-Meteo on AWS Open Data](https://registry.opendata.aws/open-meteo/)). Reading it needs the `omfiles` package ([open-meteo/open-data README](https://github.com/open-meteo/open-data)). This environment's package policy blocked installing it from public PyPI, so it waits for a machine where that is allowed. When it lands, pin Open-Meteo's `era5_seamless` model: `best_match` switches to ECMWF IFS from 2017.

## Countries are population-weighted; 9 large countries add regions

A centroid describes almost nobody. On the same CRU grid, the geographic centre and the population-weighted value differ by up to 17 °C:

| Country | Centroid Jan / Jul day high | Population-weighted Jan / Jul |
|---|---|---|
| Russia | −24 / 25 °C | −7 / 25 °C |
| Canada | −14 / 22 °C | −3 / 25 °C |
| China | −2 / 23 °C | 6 / 31 °C |
| Australia | 37 / 20 °C | 28 / 17 °C |
| Brazil | 31 / 32 °C | 30 / 25 °C |

- **Every Natural Earth place counts, weighted by `pop_max`.** The build uses all 7,342 populated places ([Natural Earth populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/)), with no top-N cut-off. The biggest cities dominate, which matches where visitors go. Natural Earth is public domain ([Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/)).
- **Regions use the places inside each polygon.** A region with no listed place falls back to its Natural Earth label point.
- **The 50m admin-1 file covers exactly the countries that need splitting.** It has 294 regions in AU, BR, CA, CN, ID, IN, RU, US and ZA (counted from the file) ([Natural Earth 50m admin-1](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/)). Its `iso_3166_2` field is the join key, so map geometry and climate data link without a lookup table. Geometry for those regions is 278 KB gzip as GeoJSON at 0.01° (measured).
- **A 1° raster heatmap waits for #8 (3D globe).** The score alone would be 64,800 cells × 12 months = 778 KB raw as uint8.

## The comfort score subtracts named penalties from 100

Each factor subtracts points; the score is `100 − Σ penalties`, clamped to 0–100. One bad factor can sink a month, and the UI can show why ("heat −70").

| Factor | Input | Penalty | Cap |
|---|---|---|---|
| Cold | average daytime high | 3.5 per °C below 20 °C | 70 |
| Heat | average daytime high | 8 per °C above 30 °C | 70 |
| Rain | mm per month | 0.19 per mm above 60 mm | 45 |
| Humidity | dew point | 4 per °C above 18 °C | 25 |
| Darkness | sunshine hours per day | 5 per hour below 6 h | 25 |
| Storms | share of 1991–2020 years with a ≥ 34 kt storm within 300 km that month | 60 × share | 30 |
| **Label** | | **best ≥ 70 · okay ≥ 45 · avoid < 45** | |

- **A weighted average fails the obvious cases.** Delhi in May has a 39 °C high but almost no rain, low humidity and full sun. A 40/25/15/20 weighted mean still rates it 60, "okay". Penalties rate it 30, "avoid". The build asserts this case.
- **Sunshine comes from cloud cover, fitted to stations.** The fit across 19 Meteostat stations with 1991–2020 or older sunshine normals is `share of possible sunshine = 0.956 − 0.745 × cloud`, R² 0.54 ([Meteostat bulk normals](https://bulk.meteostat.net/v2/normals/03772.csv.gz)). That is close to the FAO rule of thumb of 0.95 − 0.8 × cloud.
- **Only the cold slope was tuned.** Sweeping the cold and darkness knobs moved agreement with the hand labels only between 62% and 64%. A 3.5 slope keeps Delhi May, Oslo January (avoid), Bangkok January and Norway July (best) unchanged and moves Paris in January to "okay".
- **Monsoon needs no separate flag.** It is the rain penalty; a second one would count the same rain twice.
- **Crowd and price stay out.** The only open monthly source is Eurostat's nights-in-accommodation table, which covers Europe only ([Eurostat tour_occ_nim](https://ec.europa.eu/eurostat/databrowser/product/page/TOUR_OCC_NIM)). Crowds can become a Europe-only badge later.
- **Personalisation is a parameter.** All knobs live in one `SCORE` object, so #5 can recompute "beach" or "ski" profiles in the browser from the stored normals.

## The live Firestore data is wrong for 78 of 195 countries; the computed data fixes it

The Firestore export that PR #12 moved into `data/climate.json` was compared month by month with the computed values.

| Baseline | Countries | Mean \|Δ\| day high | Countries off by > 5 °C on average | Labels agree |
|---|---|---|---|---|
| The original hand-curated 65, as stored in Firestore | 65 | 3.3 °C | 14 | 52% |
| The other 130 added to Firestore | 130 | 5.4 °C | 64 | 35% |
| The same 65 in the older `countries_old.json` copy | 65 | 1.4 °C | 2 | 64% |

- **Much of the added data is noise.** Uzbekistan's day highs jump from 34.7 °C to −8.8 °C to 38.8 °C in consecutive months; the computed curve runs from 5 °C in January to 35 °C in July. Uruguay has its seasons flipped, with −3 °C in January, mid-summer. Kuwait shows 15 °C in August, where the computed value is 46 °C.
- **Most old months were filler.** 1,485 of 2,333 months were labelled "okay", and 1,833 descriptions read like "January in Andorra". The new descriptions name the main penalties, such as "Wet and humid" or "Cold and little sun", or say "Pleasant".
- **The Firestore copy drifted from the earlier hand data.** The same 65 countries match `countries_old.json` within 1.4 °C but the Firestore copy only within 3.3 °C, which points to the LLM edits made by `scripts/validate_data.ts` ([countries_old.json](../../public/data/countries_old.json)).
- **Some hand temperatures were wrong even in the older copy.** Iran is 6.8 °C off there: its population sits around Tehran at 1,200 m, where January highs are 8 °C.
- **The hand labels call some rainy and hot months "best".** It rates Nepal's July (486 mm) and Nigeria's June–September (198–235 mm a month) "best". It also rates the UAE's September (40 °C high, 25 °C dew point) "best". The score rates all of these "avoid".
- **The score is stricter on equatorial islands.** Singapore and the Maldives never reach "best", because heat, dew point and rain all apply at once. #5 profiles can relax this for beach trips.

✅ best · ⚠️ okay · ❌ avoid, with the score:

| Place | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| India | ✅ 100 | ✅ 100 | ✅ 73 | ⚠️ 49 | ❌ 27 | ❌ 11 | ❌ 6 | ❌ 15 | ❌ 33 | ⚠️ 62 | ✅ 94 | ✅ 98 |
| India · Delhi (IN-DL) | ✅ 100 | ✅ 100 | ✅ 95 | ⚠️ 48 | ❌ 30 | ❌ 20 | ❌ 11 | ❌ 17 | ❌ 42 | ✅ 74 | ✅ 100 | ✅ 100 |
| India · Kerala (IN-KL) | ⚠️ 67 | ⚠️ 60 | ⚠️ 49 | ❌ 33 | ❌ 26 | ❌ 22 | ❌ 24 | ❌ 27 | ❌ 28 | ❌ 19 | ❌ 35 | ⚠️ 65 |
| Japan | ⚠️ 57 | ⚠️ 59 | ⚠️ 64 | ✅ 83 | ✅ 84 | ⚠️ 63 | ❌ 38 | ❌ 33 | ❌ 35 | ⚠️ 60 | ✅ 78 | ⚠️ 65 |
| Thailand | ✅ 77 | ⚠️ 60 | ⚠️ 45 | ❌ 28 | ❌ 15 | ❌ 15 | ❌ 18 | ❌ 13 | ❌ 6 | ❌ 31 | ⚠️ 64 | ✅ 81 |
| Brazil | ⚠️ 52 | ⚠️ 58 | ⚠️ 54 | ✅ 70 | ✅ 84 | ✅ 91 | ✅ 96 | ✅ 98 | ✅ 94 | ✅ 84 | ✅ 76 | ⚠️ 62 |
| Norway | ❌ 6 | ❌ 17 | ❌ 38 | ⚠️ 60 | ✅ 76 | ✅ 86 | ✅ 92 | ✅ 85 | ⚠️ 67 | ❌ 35 | ❌ 16 | ❌ 5 |
| France | ❌ 44 | ⚠️ 53 | ✅ 72 | ✅ 86 | ✅ 98 | ✅ 100 | ✅ 100 | ✅ 100 | ✅ 99 | ✅ 80 | ⚠️ 55 | ❌ 43 |
| USA · Florida (US-FL) | ✅ 96 | ✅ 100 | ✅ 98 | ✅ 93 | ✅ 74 | ❌ 30 | ❌ 24 | ❌ 10 | ❌ 12 | ⚠️ 65 | ✅ 90 | ✅ 97 |
| Egypt | ✅ 99 | ✅ 100 | ✅ 100 | ✅ 100 | ✅ 84 | ⚠️ 63 | ⚠️ 53 | ⚠️ 51 | ⚠️ 69 | ✅ 94 | ✅ 100 | ✅ 100 |
| Maldives | ⚠️ 56 | ⚠️ 65 | ⚠️ 60 | ⚠️ 47 | ❌ 29 | ❌ 40 | ❌ 36 | ❌ 39 | ❌ 38 | ❌ 33 | ❌ 39 | ❌ 44 |

## `data/climate.json` keeps #12's schema and adds optional fields

```jsonc
// data/climate.json (validated by scripts/data.ts, copied to public/data/v1/climate.json)
{
  "IN": {                                    // ISO alpha-2, a code in data/countries.json
    "monthlyData": {
      "July": {
        "avgDayTemp": 32, "avgNightTemp": 25, "rainfall": 338,   // read by the UI today
        "description": "Wet and humid", "bestTime": "avoid",
        "wetDays": 13, "humidity": 77, "dewPoint": 24,          // new, optional
        "sunshine": 5.1, "seaTemp": 29, "stormRisk": 0.01, "score": 6
      }
      // ... January to December
    },
    "regions": [                             // the hand-placed tooltip regions, recomputed
      { "name": "Northern Plains", "description": "Delhi, Punjab, Uttar Pradesh", "coordinates": [28.6, 77.2], "monthlyData": { } }
    ]
  }
}

// data/climate_regions.json (not shipped yet)
{ "IN-KL": { "country": "IN", "name": "Kerala", "monthlyData": { "January": { "avgDayTemp": 32, "...": "same fields" } } } }
```

- **Old fields first, so the UI is unchanged.** `MonthData` in `src/types/country.ts` gains the new fields as optional, and `scripts/data.ts` validates their ranges.
- **Integers except `sunshine` and `stormRisk`.** Display needs no decimals, and ±0.5 °C is noise against grid smoothing.
- **Admin-1 regions live in their own file.** The tooltip lists every region, and Russia alone has 85. #6 can ship the file and join it to Natural Earth geometry on `iso_3166_2`.

## Next steps

- [ ] Merge PR #12, then this PR. GitHub retargets this PR to `main` when #12's branch is merged.
- [ ] Write `scripts/validate_climate.ts`: diff capital cities against WMO CLINO, then retire `npm run review-climate`, the Ollama check.
- [ ] #6: ship `data/climate_regions.json` and render regions using the 50m admin-1 geometry.
- [ ] Optional: swap in ERA5 from `s3://openmeteo` once `omfiles` can be installed. The output schema stays the same.

## Open questions

| Question | Who can answer | Status |
|---|---|---|
| Is the cloud-based sunshine estimate close enough in the tropics, where the fit is weakest? | CLINO validation | **OPEN** |
| Should "beach" ship as a second profile, so equatorial islands can reach "best"? | #5 finder | **OPEN** |
| Where does the attribution line go in the UI? | #4 design | **OPEN** |

<details>
<summary>Method and caveats</summary>

- **Normals.** For every 0.5° cell and calendar month, the build averages CRU TS 4.09 `tmx`, `tmn`, `pre`, `vap`, `wet` and `cld` over 1991–2020. A cell needs at least 20 of the 30 years.
- **Points.** Each place uses its nearest CRU cell with data, searching up to 3 cells (~1.5°) out for coasts and islands.
- **Humidity.** Dew point comes from vapour pressure using the Magnus formula. Relative humidity is vapour pressure over saturation at the mean of day high and night low.
- **Sunshine.** The fitted share of possible sunshine times the FAO-56 day length for mid-month. Station sunshine comes from the newest Meteostat period that reports it. Some stations only report 1961–1990.
- **Sea temperature.** The mean of ERSST v5 cells within 250 km of each place, weighted by population across the places that have one.
- **Storms.** The share of 1991–2020 years with a 6-hourly IBTrACS fix at ≥ 34 kt (WMO or USA wind, whichever is higher) within 300 km of each place, then population-weighted ([IBTrACS v04r01 CSV files](https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/)).
- **Sizes.** Measured on the minified `public/data/v1/climate.json` that `scripts/build_data.ts` writes.
- **Earlier test.** A 16-city ERA5 run through the Open-Meteo API (2011–2020) agreed on day highs within 1–2 °C. It is not part of the build.

</details>

<details>
<summary>Sources</summary>

Facts were checked against these sources on 2026-12-30. Verdicts, estimates and score knobs are this page's assessment.

- [WMO climatological normals](https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals)
- [CRU TS 4.09](https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/)
- [NOAA ERSST v5 ASCII files](https://www.ncei.noaa.gov/pub/data/cmb/ersst/v5/ascii/)
- [IBTrACS v4.01 catalog record](https://catalog.data.gov/dataset/international-best-track-archive-for-climate-stewardship-ibtracs-project-version-4-01)
- [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api)
- [WMO 1991-2020 normals archive (NCEI)](https://www.ncei.noaa.gov/pub/data/normals/WMO/)
- [ERA5 monthly means (CDS)](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means)
- [Open-Meteo pricing and limits](https://open-meteo.com/en/pricing)
- [WorldClim terms of use](https://worldclim.org/about.html)
- [NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)
- [Meteostat licence](https://dev.meteostat.net/license)
- [ERA5 daily statistics (CDS)](https://cds.climate.copernicus.eu/datasets/derived-era5-single-levels-daily-statistics)
- [Open-Meteo on AWS Open Data](https://registry.opendata.aws/open-meteo/)
- [open-meteo/open-data README](https://github.com/open-meteo/open-data)
- [Natural Earth populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/)
- [Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/)
- [Natural Earth 50m admin-1](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/)
- [Meteostat bulk normals](https://bulk.meteostat.net/v2/normals/03772.csv.gz)
- [Eurostat tour_occ_nim](https://ec.europa.eu/eurostat/databrowser/product/page/TOUR_OCC_NIM)
- [countries_old.json](../../public/data/countries_old.json)
- [IBTrACS v04r01 CSV files](https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/)

</details>
