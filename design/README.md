# Design directions (issue #4)

Three clickable prototypes on the real map and real data (`public/data/countries_old.json`, `public/data/visa_tidy_iso3.csv`). No build step.

```bash
python3 -m http.server 5180
```

Then open, from the repo root:

- http://localhost:5180/design/atlas.html: vintage cartography, paper grain, engraved water-lines, serif type, cartouche legend.
- http://localhost:5180/design/night.html: dark full-bleed globe, glowing data, glass command bar, city-light dot texture.
- http://localhost:5180/design/seasons.html: palette shifts with the month; drag the year dial (or press play) to spin through the year.

All three share `shared.js` / `shared.css`: one command bar (Layer · Month · Passport), continuous legends with real ticks (scrub them to spotlight matching countries), a click/tap country drawer (climate mini-chart, regions, visa from your passport), URL state (`?layer=best&m=3&p=IND&c=JPN`), keyboard (`1`–`4` layers, `←/→` months, `Esc` closes), a bottom sheet under 720px, and `prefers-reduced-motion`.

Screenshots are in `screenshots/`.
