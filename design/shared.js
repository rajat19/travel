// Shared engine for the design prototypes in design/*.html. No build step:
// serve the repo root (python3 -m http.server) and open /design/<name>.html.
// Each page passes a theme: { projection(), scales, decorate?, mount?, update? }.
const { d3, topojson } = window;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const LAYERS = { temp: 'Temperature', rain: 'Rainfall', best: 'Best time', visa: 'Visa' };
export const BEST_ORDER = ['best', 'okay', 'avoid'];
export const BEST_LABEL = { best: 'Best time', okay: 'Okay', avoid: 'Avoid' };
export const VISA_ORDER = ['free', 'voa', 'evisa', 'required', 'none'];
export const VISA_LABEL = { home: 'Your passport', free: 'Visa-free', voa: 'Visa on arrival', evisa: 'eVisa / ETA', required: 'Visa required', none: 'No admission', na: 'No data' };
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ISO3 + alpha-2 + numeric for every passport in visa_tidy_iso3.csv (generated from src/lib/visa.ts).
const ISO = 'AFGAF4 AGOAO24 ALBAL8 ANDAD20 AREAE784 ARGAR32 ARMAM51 ATGAG28 AUSAU36 AUTAT40 AZEAZ31 BDIBI108 BELBE56 BENBJ204 BFABF854 BGDBD50 BGRBG100 BHRBH48 BHSBS44 BIHBA70 BLRBY112 BLZBZ84 BOLBO68 BRABR76 BRBBB52 BRNBN96 BTNBT64 BWABW72 CAFCF140 CANCA124 CHECH756 CHLCL152 CHNCN156 CIVCI384 CMRCM120 CODCD180 COGCG178 COLCO170 COMKM174 CPVCV132 CRICR188 CUBCU192 CYPCY196 CZECZ203 DEUDE276 DJIDJ262 DMADM212 DNKDK208 DOMDO214 DZADZ12 ECUEC218 EGYEG818 ERIER232 ESPES724 ESTEE233 ETHET231 FINFI246 FJIFJ242 FRAFR250 FSMFM583 GABGA266 GBRGB826 GEOGE268 GHAGH288 GINGN324 GMBGM270 GNBGW624 GNQGQ226 GRCGR300 GRDGD308 GTMGT320 GUYGY328 HKGHK344 HNDHN340 HRVHR191 HTIHT332 HUNHU348 IDNID360 INDIN356 IRLIE372 IRNIR364 IRQIQ368 ISLIS352 ISRIL376 ITAIT380 JAMJM388 JORJO400 JPNJP392 KAZKZ398 KENKE404 KGZKG417 KHMKH116 KIRKI296 KNAKN659 KORKR410 KWTKW414 LAOLA418 LBNLB422 LBRLR430 LBYLY434 LCALC662 LIELI438 LKALK144 LSOLS426 LTULT440 LUXLU442 LVALV428 MACMO446 MARMA504 MCOMC492 MDAMD498 MDGMG450 MDVMV462 MEXMX484 MHLMH584 MKDMK807 MLIML466 MLTMT470 MMRMM104 MNEME499 MNGMN496 MOZMZ508 MRTMR478 MUSMU480 MWIMW454 MYSMY458 NAMNA516 NERNE562 NGANG566 NICNI558 NLDNL528 NORNO578 NPLNP524 NRUNR520 NZLNZ554 OMNOM512 PAKPK586 PANPA591 PERPE604 PHLPH608 PLWPW585 PNGPG598 POLPL616 PRKKP408 PRTPT620 PRYPY600 PSEPS275 QATQA634 ROURO642 RUSRU643 RWARW646 SAUSA682 SDNSD729 SENSN686 SGPSG702 SLBSB90 SLESL694 SLVSV222 SMRSM674 SOMSO706 SRBRS688 SSDSS728 STPST678 SURSR740 SVKSK703 SVNSI705 SWESE752 SWZSZ748 SYCSC690 SYRSY760 TCDTD148 TGOTG768 THATH764 TJKTJ762 TKMTM795 TLSTL626 TONTO776 TTOTT780 TUNTN788 TURTR792 TUVTV798 TWNTW158 TZATZ834 UGAUG800 UKRUA804 URYUY858 USAUS840 UZBUZ860 VATVA336 VCTVC670 VENVE862 VNMVN704 VUTVU548 WSMWS882 XKXXK999 YEMYE887 ZAFZA710 ZMBZM894 ZWEZW716';
const regionName = new Intl.DisplayNames(['en'], { type: 'region' });
export const flag = (a2) => (a2 ? String.fromCodePoint(...[...a2].map((c) => 127397 + c.charCodeAt(0))) : '');

const visaKind = (raw) => {
  const v = (raw || '').trim().toLowerCase();
  if (v === '-1') return { kind: 'home' };
  if (/^\d+$/.test(v)) return { kind: 'free', days: +v };
  if (v === 'visa free' || v === 'freedom of movement') return { kind: 'free' };
  if (v === 'visa on arrival') return { kind: 'voa' };
  if (v === 'e-visa' || v === 'eta') return { kind: 'evisa', eta: v === 'eta' };
  if (v === 'visa required') return { kind: 'required' };
  if (v === 'no admission') return { kind: 'none' };
  return { kind: 'na' };
};

async function load() {
  const [world, climate, csv] = await Promise.all([
    d3.json('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'),
    d3.json('../public/data/countries_old.json'),
    d3.text('../public/data/visa_tidy_iso3.csv'),
  ]);
  const byA3 = {}, byNum = {};
  for (const t of ISO.split(' ')) {
    const iso = { a3: t.slice(0, 3), a2: t.slice(3, 5), n: +t.slice(5) };
    iso.name = regionName.of(iso.a2);
    byA3[iso.a3] = byNum[iso.n] = iso;
  }
  const climateByA3 = Object.fromEntries(climate.map((c) => [c.alternativeCodes.alpha3, c]));
  const visa = {};
  for (const line of csv.split('\n').slice(1)) {
    const [p, d, r] = line.split(',');
    if (r) (visa[p] ||= {})[d] = visaKind(r);
  }
  const geoms = world.objects.countries.geometries.filter((g) => g.properties.name !== 'Antarctica');
  const features = topojson.feature(world, { ...world.objects.countries, geometries: geoms }).features.map((f) => {
    const iso = byNum[+f.id];
    const c = iso && climateByA3[iso.a3];
    return Object.assign(f, { key: iso?.a3 || f.properties.name, a3: iso?.a3, a2: iso?.a2, name: c?.name || iso?.name || f.properties.name, climate: c });
  });
  const passports = Object.keys(visa).map((a3) => byA3[a3] || { a3, name: a3 }).sort((a, b) => a.name.localeCompare(b.name));
  return { features, land: topojson.merge(world, geoms), visa, passports, byA3, climateCount: climate.length };
}

export async function boot(theme) {
  const data = await load();
  const $ = (s) => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const state = {
    layer: LAYERS[q.get('layer')] ? q.get('layer') : 'best',
    m: clamp(+q.get('m') || new Date().getMonth() + 1, 1, 12),
    p: data.visa[q.get('p')] ? q.get('p') : '',
    c: q.get('c') || '',
  };

  // ---------- scales ----------
  const temp = d3.scaleSequential(theme.scales.temp).domain([-10, 40]).clamp(true);
  const rain = d3.scaleSequentialSqrt(theme.scales.rain).domain([0, 300]).clamp(true);
  const month = () => MONTHS[state.m - 1];
  const md = (f, m = month()) => f.climate?.monthlyData?.[m];
  const value = (f, layer = state.layer) => {
    if (layer === 'visa') {
      if (!state.p) return undefined;
      return f.a3 === state.p ? 'home' : data.visa[state.p]?.[f.a3]?.kind || 'na';
    }
    const d = md(f);
    return d && { temp: d.avgDayTemp, rain: d.rainfall, best: d.bestTime }[layer];
  };
  const colour = (f) => {
    const v = value(f);
    if (v == null || v === 'na') return theme.scales.none;
    if (state.layer === 'temp') return temp(v);
    if (state.layer === 'rain') return rain(v);
    return theme.scales[state.layer][v];
  };
  const fmt = (v, layer = state.layer) => {
    if (v == null) return 'No data yet';
    if (layer === 'temp') return `${v}°C`;
    if (layer === 'rain') return `${v} mm`;
    if (layer === 'best') return BEST_LABEL[v];
    return VISA_LABEL[v];
  };

  // ---------- DOM scaffold ----------
  document.body.insertAdjacentHTML('beforeend', `
    <div id="map" aria-label="World map"></div>
    <nav id="bar" aria-label="Map controls">
      <div class="brand">${theme.brand || 'Wanderer'}</div>
      <div class="seg" role="radiogroup" aria-label="Layer">
        ${Object.entries(LAYERS).map(([k, l]) => `<button type="button" role="radio" data-layer="${k}">${l}</button>`).join('')}
      </div>
      <div class="month">
        <button type="button" class="play" aria-label="Play through the year">▶</button>
        <input type="range" min="1" max="12" step="1" aria-label="Month">
        <output></output>
      </div>
      <label class="passport"><span>Passport</span>
        <select aria-label="Your passport"><option value="">Choose…</option>
          ${data.passports.map((p) => `<option value="${p.a3}">${flag(p.a2)} ${p.name}</option>`).join('')}
        </select>
      </label>
      <button type="button" class="finder" disabled title="Coming soon: tell us what you want, we find where and when">✦ <span>Where should I go?</span></button>
    </nav>
    <div id="legend" aria-live="polite"></div>
    <div class="zoomctl" role="group" aria-label="Zoom">
      <button type="button" data-z="1.6" aria-label="Zoom in">+</button>
      <button type="button" data-z="0.625" aria-label="Zoom out">−</button>
      <button type="button" data-z="0" aria-label="Reset view">⤢</button>
    </div>
    <div id="tip" role="tooltip"></div>
    <aside id="drawer" aria-label="Country details" aria-hidden="true">
      <button type="button" class="grip" aria-label="Expand or collapse"></button>
      <div class="drawer-body"></div>
    </aside>`);

  // ---------- map ----------
  const mapEl = $('#map');
  const svg = d3.select(mapEl).append('svg');
  const defs = svg.append('defs');
  const zoomG = svg.append('g');
  const below = zoomG.append('g').attr('class', 'below');
  const countriesG = zoomG.append('g').attr('class', 'countries');
  const above = zoomG.append('g').attr('class', 'above').style('pointer-events', 'none');
  const projection = theme.projection();
  const path = d3.geoPath(projection);
  const api = { state, set, data, svg, defs, below, above, projection, path, temp, rain, value, colour, fmt, md, month, theme };

  const countries = countriesG.selectAll('path').data(data.features).join('path')
    .attr('class', 'country').attr('tabindex', 0).attr('role', 'button')
    .attr('aria-label', (f) => f.name)
    .on('pointerenter', (e, f) => e.pointerType === 'mouse' && showTip(e, f))
    .on('pointermove', (e) => e.pointerType === 'mouse' && moveTip(e))
    .on('pointerleave', hideTip)
    .on('click', (e, f) => set({ c: state.c === f.key ? '' : f.key }))
    .on('keydown', (e, f) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set({ c: f.key }); }
    });

  const zoom = d3.zoom().scaleExtent([1, 8]).on('zoom', (e) => {
    zoomG.attr('transform', e.transform);
    mapEl.style.setProperty('--k', e.transform.k);
  });
  svg.call(zoom);

  function layout() {
    const { width: w, height: h } = mapEl.getBoundingClientRect();
    const mobile = w < 720;
    svg.attr('viewBox', `0 0 ${w} ${h}`);
    const top = mobile ? 70 : 84, bottom = mobile ? 150 : 24;
    projection.fitExtent([[16, top], [w - 16, h - bottom]], { type: 'Sphere' });
    countries.attr('d', path);
    Object.assign(api, { width: w, height: h, mobile });
    below.selectAll('*').remove();
    above.selectAll('*').remove();
    theme.decorate?.(api);
    zoom.extent([[0, 0], [w, h]]).translateExtent([[0, 0], [w, h]]);
    // Portrait phones: start zoomed in on the old world rather than a thin strip.
    const [[, y0], [, y1]] = path.bounds({ type: 'Sphere' });
    const k = mobile ? clamp((h - top - bottom) / (y1 - y0) * 0.9, 1, 3) : 1;
    const [cx, cy] = projection([45, 25]);
    svg.call(zoom.transform, k > 1 ? d3.zoomIdentity.translate(w / 2, (top + h - bottom) / 2).scale(k).translate(-cx, -cy) : d3.zoomIdentity);
  }
  api.zoomBy = (f) => svg.transition().duration(reduceMotion() ? 0 : 300).call(zoom.scaleBy, f);
  api.zoomReset = () => layout();
  document.querySelectorAll('.zoomctl button').forEach((b) => b.addEventListener('click', () => (+b.dataset.z ? api.zoomBy(+b.dataset.z) : layout())));

  // ---------- tooltip ----------
  const tip = $('#tip');
  function showTip(e, f) {
    tip.innerHTML = `<b>${flag(f.a2)} ${f.name}</b><span>${fmt(value(f))}</span>`;
    tip.classList.add('on');
    moveTip(e);
    legendPointer(value(f));
  }
  function moveTip(e) { tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`; }
  function hideTip() { tip.classList.remove('on'); legendPointer(null); }

  // ---------- command bar ----------
  const bar = $('#bar');
  bar.querySelectorAll('[data-layer]').forEach((b) => b.addEventListener('click', () => set({ layer: b.dataset.layer })));
  const range = bar.querySelector('input[type=range]');
  range.addEventListener('input', () => { stopPlay(); set({ m: +range.value }); });
  const select = bar.querySelector('select');
  select.addEventListener('change', () => set({ p: select.value }));
  let timer = null;
  const playBtn = bar.querySelector('.play');
  function stopPlay() { clearInterval(timer); timer = null; playBtn.textContent = '▶'; playBtn.setAttribute('aria-pressed', 'false'); theme.update?.(api); }
  api.togglePlay = () => {
    if (timer) return stopPlay();
    if (state.layer === 'visa') set({ layer: 'best' });
    playBtn.textContent = '❚❚'; playBtn.setAttribute('aria-pressed', 'true');
    timer = setInterval(() => set({ m: (state.m % 12) + 1 }), theme.playMs || 1200);
    theme.update?.(api);
  };
  api.stopPlay = stopPlay;
  playBtn.addEventListener('click', api.togglePlay);

  // ---------- legend ----------
  const legend = $('#legend');
  let legendX = null;
  function renderLegend() {
    const l = state.layer;
    const n = data.features.filter((f) => value(f) != null && value(f) !== 'na').length;
    let body = '', note = '';
    if (l === 'temp' || l === 'rain') {
      note = l === 'temp'
        ? `Average daytime high in ${month()} · ${data.climateCount} countries with climate data`
        : `Average rainfall in ${month()} · ${data.climateCount} countries with climate data`;
    } else if (l === 'best') {
      note = `How ${month()} rates for a trip · ${data.climateCount} countries rated`;
    } else if (!state.p) {
      body = `<button type="button" class="pick-passport">Choose your passport to see where you can go →</button>`;
    } else {
      const p = data.byA3[state.p];
      note = `From a ${flag(p?.a2)} ${p?.name || state.p} passport · ${n - 1} destinations`;
    }
    legend.innerHTML = `<h3>${theme.legendTitle?.(l, api) || LAYERS[l]}</h3><div class="lg-body">${body}</div><p class="lg-note">${note}</p>`;
    legend.querySelector('.pick-passport')?.addEventListener('click', () => select.focus());
    const host = d3.select(legend).select('.lg-body');
    if (l === 'temp' || l === 'rain') {
      const W = Math.min(240, innerWidth - 90), H = 14;
      const x = (l === 'temp' ? d3.scaleLinear([-10, 40], [0, W]) : d3.scaleSqrt([0, 300], [0, W]));
      const s = l === 'temp' ? temp : rain;
      const g = host.append('svg').attr('width', W + 40).attr('height', H + 34).append('g').attr('transform', 'translate(14,10)');
      g.append('g').attr('class', 'lg-ramp').selectAll('rect').data(d3.range(0, W, 2)).join('rect')
        .attr('x', (d) => d).attr('width', 2.5).attr('height', H).attr('fill', (d) => s(x.invert(d)));
      g.append('rect').attr('class', 'lg-frame').attr('width', W).attr('height', H).attr('fill', 'none');
      const ticks = l === 'temp' ? [-10, 0, 10, 20, 30, 40] : [0, 25, 50, 100, 200, 300];
      g.append('g').attr('class', 'lg-axis').attr('transform', `translate(0,${H})`)
        .call(d3.axisBottom(x).tickValues(ticks).tickSize(4).tickFormat((d, i) => (l === 'temp' ? `${d}°` : d) + (i === ticks.length - 1 ? (l === 'temp' ? '+' : '+ mm') : '')));
      g.append('path').attr('class', 'lg-ptr').attr('d', 'M0,-2 L-5,-9 L5,-9 Z').style('opacity', 0);
      legendX = x;
      // Scrub the ramp to spotlight every country near that value.
      g.append('rect').attr('width', W).attr('height', H + 10).attr('y', -5).attr('fill', 'transparent').style('cursor', 'crosshair')
        .on('pointermove', (e) => {
          const v = x.invert(d3.pointer(e)[0]);
          const tol = l === 'temp' ? 3 : Math.max(10, v * 0.25);
          spotlight((f) => { const fv = value(f); return fv != null && Math.abs(fv - v) <= tol; });
          legendPointer(v);
        })
        .on('pointerleave', () => { spotlight(null); legendPointer(null); });
    } else if (l === 'best' || state.p) {
      legendX = null;
      const order = l === 'best' ? BEST_ORDER : ['home', ...VISA_ORDER];
      const labels = l === 'best' ? BEST_LABEL : VISA_LABEL;
      const counts = d3.rollup(data.features, (v) => v.length, (f) => value(f));
      const items = host.append('ul').attr('class', 'lg-items').selectAll('li').data(order).join('li')
        .attr('tabindex', 0)
        .on('pointerenter focus', (e, k) => spotlight((f) => value(f) === k))
        .on('pointerleave blur', () => spotlight(null));
      items.append('svg').attr('width', 16).attr('height', 16).append('rect').attr('class', 'lg-sw')
        .attr('x', 1).attr('y', 1).attr('width', 14).attr('height', 14).attr('rx', theme.swatchRadius ?? 3)
        .attr('fill', (k) => theme.scales[l][k]);
      items.append('span').text((k) => labels[k]);
      items.append('em').text((k) => counts.get(k) || 0);
    }
  }
  function legendPointer(v) {
    if (!legendX) return;
    const ptr = d3.select(legend).select('.lg-ptr');
    if (v == null || typeof v !== 'number') return ptr.style('opacity', 0);
    ptr.style('opacity', 1).attr('transform', `translate(${legendX(Math.max(legendX.domain()[0], Math.min(legendX.domain()[1], v)))},0)`);
  }
  function spotlight(pred) {
    countries.classed('dim', pred ? (f) => !pred(f) : false);
  }

  // ---------- drawer ----------
  const drawer = $('#drawer');
  const dbody = drawer.querySelector('.drawer-body');
  drawer.querySelector('.grip').addEventListener('click', () => drawer.classList.toggle('tall'));
  function bestRanges(c) {
    const best = MONTHS.map((m) => c.monthlyData[m]?.bestTime === 'best');
    if (best.every(Boolean)) return 'All year';
    if (!best.some(Boolean)) return '—';
    const out = [];
    for (let i = 0; i < 12; i++) {
      if (best[i] && !best[(i + 11) % 12]) {
        let j = i;
        while (best[(j + 1) % 12] && (j + 1) % 12 !== i) j++;
        out.push(i === j % 12 ? MONTHS[i].slice(0, 3) : `${MONTHS[i].slice(0, 3)}–${MONTHS[j % 12].slice(0, 3)}`);
      }
    }
    return out.join(', ');
  }
  function renderDrawer() {
    const f = data.features.find((x) => x.key === state.c);
    drawer.classList.toggle('open', !!f);
    drawer.setAttribute('aria-hidden', String(!f));
    document.body.classList.toggle('drawer-open', !!f);
    if (!f) return;
    const c = f.climate, d = md(f);
    const p = state.p && data.byA3[state.p];
    const v = state.p && (f.a3 === state.p ? { kind: 'home' } : data.visa[state.p]?.[f.a3]);
    const visaLine = !state.p
      ? `<button type="button" class="pick-passport">Set your passport to see entry rules →</button>`
      : v?.kind === 'home' ? `<b>Home turf.</b> This is your passport country.`
        : `<span class="badge visa-${v?.kind || 'na'}">${VISA_LABEL[v?.kind || 'na']}</span>
           ${v?.days ? `<span>up to ${v.days} days</span>` : ''}${v?.eta ? `<span>ETA (electronic travel authorisation)</span>` : ''}
           <small>with a ${flag(p.a2)} ${p.name} passport</small>`;
    dbody.innerHTML = `
      <header><span class="flag">${flag(f.a2)}</span><div><h2>${f.name}</h2>
        ${c ? `<p class="sub">Best months: <b>${bestRanges(c)}</b></p>` : ''}</div>
        <button type="button" class="close" aria-label="Close">×</button></header>
      ${c && d ? `
        <section class="now">
          <p class="eyebrow">In ${month()}</p>
          <p class="big"><span>${d.avgDayTemp}°</span><small>/ ${d.avgNightTemp}° nights</small></p>
          <p class="facts"><span>${d.rainfall} mm rain</span><span class="badge best-${d.bestTime}">${BEST_LABEL[d.bestTime]}</span></p>
          <p class="desc">${d.description}</p>
        </section>
        <section><p class="eyebrow">The year in ${f.name}</p><svg class="mini" role="img" aria-label="Monthly temperature and rainfall"></svg>
          <p class="mini-key"><i class="k-day"></i>Day °C <i class="k-night"></i>Night °C <i class="k-rain"></i>Rain mm</p></section>
        ${c.regions?.length ? `<section class="regions"><p class="eyebrow">Regions in ${month()}</p>
          ${c.regions.map((r) => { const rd = r.monthlyData[month()]; return `<div class="region"><span><b>${r.name}</b><small>${r.description}</small></span><span>${rd.avgDayTemp}°</span><span class="badge best-${rd.bestTime}">${BEST_LABEL[rd.bestTime]}</span></div>`; }).join('')}</section>` : ''}
      ` : `<section class="now"><p class="desc">Climate data for ${f.name} is coming soon. Visa info is below.</p></section>`}
      <section class="visa"><p class="eyebrow">Getting in</p><div class="visa-line">${visaLine}</div></section>`;
    dbody.querySelector('.close').addEventListener('click', () => set({ c: '' }));
    dbody.querySelector('.pick-passport')?.addEventListener('click', () => select.focus());
    if (c) drawMini(dbody.querySelector('.mini'), c);
  }
  function drawMini(el, c) {
    const W = 320, H = 150, m = { t: 10, r: 28, b: 30, l: 26 };
    const s = d3.select(el).attr('viewBox', `0 0 ${W} ${H}`);
    const rows = MONTHS.map((k, i) => ({ i, ...c.monthlyData[k] }));
    const x = d3.scaleBand(d3.range(12), [m.l, W - m.r]).padding(0.18);
    const yT = d3.scaleLinear([Math.min(-5, d3.min(rows, (r) => r.avgNightTemp)), Math.max(35, d3.max(rows, (r) => r.avgDayTemp))], [H - m.b, m.t]).nice();
    const yR = d3.scaleLinear([0, Math.max(150, d3.max(rows, (r) => r.rainfall))], [H - m.b, m.t + 30]);
    s.append('rect').attr('class', 'mini-hl').attr('x', x(state.m - 1) - 3).attr('width', x.bandwidth() + 6).attr('y', m.t - 6).attr('height', H - m.b - m.t + 22).attr('rx', 4);
    s.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'mini-rain')
      .attr('x', (r) => x(r.i)).attr('width', x.bandwidth()).attr('y', (r) => yR(r.rainfall)).attr('height', (r) => yR(0) - yR(r.rainfall)).attr('rx', 1.5);
    const line = (k) => d3.line().x((r) => x(r.i) + x.bandwidth() / 2).y((r) => yT(r[k])).curve(d3.curveMonotoneX)(rows);
    s.append('path').attr('class', 'mini-night').attr('d', line('avgNightTemp'));
    s.append('path').attr('class', 'mini-day').attr('d', line('avgDayTemp'));
    s.append('g').selectAll('circle').data(rows).join('circle').attr('class', 'mini-dot')
      .attr('cx', (r) => x(r.i) + x.bandwidth() / 2).attr('cy', (r) => yT(r.avgDayTemp)).attr('r', (r) => (r.i === state.m - 1 ? 3.5 : 0));
    s.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'mini-best')
      .attr('x', (r) => x(r.i)).attr('width', x.bandwidth()).attr('y', H - m.b + 4).attr('height', 5).attr('rx', 1)
      .attr('fill', (r) => theme.scales.best[r.bestTime]);
    s.append('g').attr('class', 'mini-axis').selectAll('text').data(rows).join('text')
      .attr('x', (r) => x(r.i) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').text((r) => MONTHS[r.i][0]);
    s.append('g').attr('class', 'mini-axis').attr('transform', `translate(${m.l - 4},0)`)
      .call(d3.axisLeft(yT).ticks(4).tickSize(0).tickFormat((d) => `${d}°`)).call((g) => g.select('.domain').remove());
    s.append('g').attr('class', 'mini-axis').attr('transform', `translate(${W - m.r + 4},0)`)
      .call(d3.axisRight(yR).ticks(3).tickSize(0)).call((g) => g.select('.domain').remove());
    // Click a month column to jump the whole map there.
    s.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.i) - 3).attr('width', x.bandwidth() + 6)
      .attr('y', 0).attr('height', H).attr('fill', 'transparent').style('cursor', 'pointer')
      .on('click', (e, r) => set({ m: r.i + 1 }))
      .append('title').text((r) => `${MONTHS[r.i]}: ${r.avgDayTemp}° / ${r.avgNightTemp}°, ${r.rainfall} mm. ${r.description}`);
  }

  // ---------- state ----------
  // Fly the selected country clear of the drawer (right panel on desktop, bottom sheet on phones).
  function reveal(f) {
    const t = d3.zoomTransform(svg.node());
    const [cx, cy] = path.centroid(f);
    const [x, y] = t.apply([cx, cy]);
    const hidden = api.mobile ? y > api.height * 0.36 : x > api.width - 440;
    if (!hidden) return;
    const k = Math.max(t.k, api.mobile ? 2.2 : 1.6);
    const to = api.mobile ? [api.width / 2, api.height * 0.22] : [(api.width - 420) / 2, api.height / 2];
    svg.transition().duration(reduceMotion() ? 0 : 750).call(zoom.transform, d3.zoomIdentity.translate(...to).scale(k).translate(-cx, -cy));
  }
  function set(patch) {
    const prevC = state.c;
    Object.assign(state, patch);
    if (state.c && state.c !== prevC) {
      const f = data.features.find((x) => x.key === state.c);
      if (f) reveal(f);
    }
    const u = new URLSearchParams();
    u.set('layer', state.layer); u.set('m', state.m);
    if (state.p) u.set('p', state.p);
    if (state.c) u.set('c', state.c);
    history.replaceState(null, '', `?${u}`);
    render();
  }
  function render() {
    bar.querySelectorAll('[data-layer]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.layer === state.layer)));
    bar.dataset.layer = state.layer;
    document.body.dataset.layer = state.layer;
    range.value = state.m;
    bar.querySelector('output').textContent = MONTHS[state.m - 1].slice(0, 3);
    select.value = state.p;
    countries.attr('fill', colour)
      .classed('has-data', (f) => value(f) != null && value(f) !== 'na')
      .classed('sel', (f) => f.key === state.c);
    countries.filter('.sel').raise();
    renderLegend();
    renderDrawer();
    theme.update?.(api);
  }

  addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === 'Escape') set({ c: '' });
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { stopPlay(); set({ m: ((state.m - 1 + (e.key === 'ArrowRight' ? 1 : 11)) % 12) + 1 }); }
    const layer = Object.keys(LAYERS)[+e.key - 1];
    if (layer) set({ layer });
  });
  addEventListener('resize', () => { layout(); renderLegend(); });

  theme.mount?.(api);
  layout();
  set({});
  const f0 = data.features.find((x) => x.key === state.c);
  if (f0) reveal(f0);
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));
  return api;
}
