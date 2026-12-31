# Wanderer

**Where to go, and when.** A world map of travel seasons, visa rules and passport power. Live at **[rajat19.github.io/travel](https://rajat19.github.io/travel/)**.

<!-- Screenshots live in docs/screenshots/. Each is a deep link listed in SHOTS in docs/screenshots/shoot.mjs; retake them all with `npm run build && npm run preview`, then `node docs/screenshots/shoot.mjs`. -->
![Wanderer: the best-time map for April, with the year dial](docs/screenshots/hero.webp)

It is a static site with no backend: all the data ships as JSON built into `public/data/v1/`.

## Features

### Seasons map and year dial

![Daytime temperature in January](docs/screenshots/climate.webp)

Four layers: **Temperature**, **Rainfall**, **Best time** and **Visa**, switched from the command bar or with `1`–`4`. Climate covers 234 countries, as 1991–2020 monthly averages. **Best time** comes from a 0–100 comfort score: points come off for daytime highs under 20 °C or over 30 °C, more than 60 mm of rain, muggy air, under 6 hours of sun and tropical-storm risk. A score of 70 or more is *best*, and 45 or more is *okay*. Drag the dial, press `←`/`→`, or hit play to step through the months. The palette and the "sun overhead" line follow the month. Hover a legend entry, or scrub along the colour ramp, to light up the matching countries.

### Visa layer

![India's passport on the visa layer, with Thailand open: visa-free for up to 60 days](docs/screenshots/visa.webp)

Choose a passport (199 of them) and each country shows how you get in: visa-free, visa on arrival, eVisa/ETA, visa required, or no admission. The legend counts each kind. A country's drawer shows the rule and the visa-free stay, such as *up to 60 days*.

### Passport power

![India and US passports compared, with the countries an Indian passport unlocks with a US visa](docs/screenshots/passport-power.webp)

- **Rank:** a mobility rank sits next to the picker (India: **#141 of 199**). Visa-free and visa on arrival score 1, eVisa/ETA 0.5, and visa required 0.
- **Compare (`p2`):** under *Travelling with*, add a second passport. The map then shows the weaker of the two passports for each country.
- **Unlocks:** these list where a US, UK, Schengen, Canadian, Japanese or Australian visa or residence permit gets you in. There are 18 hand-checked rules, each with its official source and the date it was last verified.
- **Changes:** *What changed recently* lists the visa changes the weekly data sync finds.

### Where should I go?

<p>
  <img src="docs/screenshots/finder.webp" width="49%" alt="The finder: 20–30 °C in April, visa-free or on arrival for India, with top picks">
  <img src="docs/screenshots/weather-twin.webp" width="49%" alt="Weather twin: places that feel like Japan in April, in October">
</p>

Press `F`, or the ✦ button, to open the finder. Set any of these:

- months and a daytime temperature range
- the most rain, in mm or rainy days
- the highest humidity
- the entry types you accept for your passport, and a minimum visa-free stay
- a region

Countries that miss a filter are dimmed on the map. The rest are ranked by comfort score in the best of your months. **Weather twin** takes a place and month you know, such as Japan in April, and lists the five places that feel most like it in a month you pick. It compares day and night temperature, rain, humidity and sunshine.

### Country drawer and bottom sheet

<p>
  <img src="docs/screenshots/drawer.webp" width="76%" alt="Japan's drawer on desktop">
  <img src="docs/screenshots/bottom-sheet.webp" width="22%" alt="Japan's bottom sheet on a phone">
</p>

Click a country to open a drawer on desktop, or a bottom sheet on phones. It shows this month's day and night temperatures, rain and rating, plus a 12-month chart you can click to jump months, and the entry rule for your passport. Back or `Esc` closes it.

### Country pages

<p>
  <img src="docs/screenshots/country-page.webp" width="60%" alt="Australia's country page: radial year chart, month details, daylight, regions and the month-by-month table">
  <img src="docs/screenshots/share-card.png" width="38%" alt="The link-preview card for Japan">
</p>

`/country/<iso3>/` (for example [`/country/jpn/`](https://rajat19.github.io/travel/country/jpn/)) is a full page for each country, opened from the drawer's *Open full page →* link. It has:

- a **radial year chart**: rain bars, a night-to-day temperature band, and an outer band sized by comfort score and coloured by best time
- month details: comfort score, rainy days, sunshine, humidity, sea temperature, storm risk and daylight
- the entry rule for your passport, and hours of daylight by month
- a **regional heatmap** for Australia, Brazil, Canada, China, India, Indonesia, Russia, South Africa and the US
- an accessible month-by-month table

Every page is prerendered with its own title and **share card**, so links preview well in chats and social posts. Other codes and names, such as `/country/JP` or `/country/japan`, redirect there.

### Dark mode and shareable links

<p>
  <img src="docs/screenshots/dark.webp" width="76%" alt="Dark mode: July temperatures, with Egypt open">
  <img src="docs/screenshots/dark-phone.webp" width="22%" alt="Dark mode on a phone">
</p>

Dark mode follows your OS setting. The toggle in the command bar saves your choice. In dark mode the scales are lightest where it is hot, wet or a good time to go. The light scales are colour-blind-safe ColorBrewer ramps, and no layer puts red against green.

The whole view lives in the URL, so any screen can be shared. For example, [`?layer=visa&m=3&p=IND&c=JPN`](https://rajat19.github.io/travel/?layer=visa&m=3&p=IND&c=JPN).

| Param | Meaning |
|---|---|
| `layer` | `temp`, `rain`, `best` (default) or `visa` |
| `m` | Month, `1`–`12` (default: the current month) |
| `p` | Your passport, as ISO3, ISO2 or a name (`IND`, `in` and `India` all work) |
| `p2` | A second passport to compare on the visa layer |
| `c` | The open country |
| `f`, `fm`, `flo`, `fhi`, `frain`/`fwet`, `fhum`, `fv`, `fd`, `freg`, `fw`/`fwa`/`fwb` | Finder state: open, months, temperature range, rain, humidity, visa types, visa-free days, region, weather twin |

Country pages read `m` and `p` too.

## Data sources

| Data | Source | Licence |
|---|---|---|
| Climate normals, 1991–2020 (day and night temperature, rain, rainy days, humidity, cloud) | [CRU TS 4.09](https://crudata.uea.ac.uk/cru/data/hrg/cru_ts_4.09/), Climatic Research Unit (University of East Anglia) and Met Office. Harris et al., [*Scientific Data* 7, 109 (2020)](https://doi.org/10.1038/s41597-020-0453-3) | [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) |
| Sea surface temperature | [NOAA ERSST v5](https://www.ncei.noaa.gov/products/extended-reconstructed-sst) | Public domain |
| Tropical-storm risk | [NOAA IBTrACS v04r01](https://www.ncei.noaa.gov/products/international-best-track-archive) | Public domain |
| Sunshine fit (cloud cover to hours of sun) | [Meteostat](https://meteostat.net/) station normals | [CC BY 4.0](https://dev.meteostat.net/license) |
| Population weighting and admin-1 regions | [Natural Earth](https://www.naturalearthdata.com/) | Public domain |
| Visa requirements | [passport-index-dataset](https://github.com/ilyankou/passport-index-dataset) by Ilya Ilyankou, from [Passport Index](https://www.passportindex.org/) | MIT |
| Visa unlocks | Hand-curated in `data/visa_unlocks.json`. Each rule links the official page it comes from | — |
| Map shapes | [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth 1:50m) | ISC |

[docs/research/climate-data.md](docs/research/climate-data.md) explains how the climate data was chosen, weighted by population and checked. Borders come from world-atlas and may not match every government's official view.

## How the data is built

`data/` is the source of truth:

- `countries.json`: the registry
- `climate.json` and `climate_regions.json`
- `visa_tidy_iso3.csv`
- `visa_unlocks.json`
- `visa_changes.json`

`scripts/build_data.ts` checks all of it against zod schemas, then writes compact files to `public/data/v1/`, which is gitignored:

- `countries.json` and `climate.json`
- `visa/<ISO3>.json`: one per passport, loaded only when that passport is picked
- `regions/<ISO3>.json`: loaded only by that country's page
- `passport_rank.json`, `visa_unlocks.json` and `visa_changes.json`

It runs before every `npm run dev` and `npm run build`.

- **Climate** is generated, so don't edit `data/climate*.json` by hand. Change `scripts/build_climate.ts` and run `npm run build:climate`. The first run downloads about 420 MB of source data and caches it.
- **Visa:** [`update-visa-data.yml`](.github/workflows/update-visa-data.yml) runs every Monday at 06:00 UTC. It pulls the latest passport-index-dataset CSV and checks it. It then writes a per-passport changelog as the PR description, adds the changes to `data/visa_changes.json`, and opens or updates the `data/visa-update` PR. Upstream was last updated in January 2025, so the changes feed stays empty until the upstream data changes.
- **Country pages:** `scripts/build_pages.ts` runs after `vite build`. It writes `dist/country/<iso3>/index.html` for each of the 237 countries, a share card in `dist/og/<iso3>.png`, `404.html` and `sitemap.xml`.

## Local development

You need Node 20.19+ or 22.12+, the minimum for Vite 7. CI uses Node 22.

```bash
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Build the data, then start Vite with hot reload |
| `npm run build` | Build the data, run `vite build`, then prerender the country pages |
| `npm run preview` | Serve `dist/` at http://localhost:4173/travel/ |
| `npm test` | Daylight, passport-rank and finder checks (Node's test runner) |
| `npm run typecheck` | `tsc` over the app and the Vite config |
| `npm run lint` | ESLint |
| `npm run validate-data` | Check `data/` against the schemas without writing anything |
| `npm run build:climate` | Recompute `data/climate.json` and `data/climate_regions.json` from the source datasets |
| `npm run review-climate` | Optional: ask a local Ollama model to sanity-check `data/climate.json` |

CI ([`ci.yml`](.github/workflows/ci.yml)) runs `validate-data`, `typecheck`, `lint`, `test` and `build` on every pull request.

## Deploy

Every push to `main` triggers [`deploy.yml`](.github/workflows/deploy.yml). It builds the site and publishes `dist/` to GitHub Pages at https://rajat19.github.io/travel/. Everything is served under the `/travel/` base path, which is set by `base` in `vite.config.ts` and the router's `basename`. Country pages are prerendered, and `404.html` is a copy of the app shell, so deep links work without a server.

## License

MIT. See [LICENSE](LICENSE).
