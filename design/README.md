# Design directions (issue #4)

Three clickable prototypes on the real map and real data (`public/data/countries_old.json`, `public/data/visa_tidy_iso3.csv`). No build step.

From the repo root:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/design/ to compare. The tabs switch direction and keep your layer, month, passport and country, and "Side by side" shows all three at phone width. Each one also opens on its own:

- `design/atlas.html`: vintage cartography, paper grain, engraved water-lines, serif type, cartouche legend.
- `design/night.html`: dark full-bleed globe, glowing data, glass command bar, city-light dot texture.
- `design/seasons.html`: palette shifts with the month; drag the year dial (or press play) to spin through the year.

The map outline, D3 and fonts load from CDNs, so you need to be online.

All three share `shared.js` / `shared.css`: one command bar (Layer · Month · Passport), continuous legends with real ticks (scrub them to spotlight matching countries), a click/tap country drawer (climate mini-chart, regions, visa from your passport), URL state (`?layer=best&m=3&p=IND&c=JPN`), keyboard (`1`–`4` layers, `←/→` months, `Esc` closes), a bottom sheet under 720px, and `prefers-reduced-motion`.

Screenshots are in `screenshots/`.
