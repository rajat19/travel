// Retakes the README screenshots with headless Chrome over the DevTools protocol. No dependencies (Node 22+).
//   npm run build && npm run preview          (in one terminal)
//   node docs/screenshots/shoot.mjs [name...]  (in another; no names = every shot)
// CHROME overrides the browser path, BASE the site URL.
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.env.BASE ?? 'http://localhost:4173/travel';
const OUT = new URL('.', import.meta.url).pathname;
const DESKTOP = { width: 1280, height: 800, scale: 1, mobile: false };
const PHONE = { width: 390, height: 844, scale: 2, mobile: true };

// Each shot is a deep link; `js` runs after load (open a <details>, scroll a panel, type a trip search).
const TYPE = `const i = document.querySelector('.f-search input'); i.value = 'warm beach in Feb, visa-free for Indians, under 8h flight'; i.form.requestSubmit()`;
const SHOTS = [
  { name: 'hero', path: '/?layer=best&m=4', ...DESKTOP, scheme: 'light' },
  { name: 'climate', path: '/?layer=temp&m=1', ...DESKTOP, scheme: 'light' },
  { name: 'visa', path: '/?layer=visa&p=IND&c=THA&m=1', ...DESKTOP, scheme: 'light' },
  { name: 'passport-power', path: '/?layer=visa&p=IND&p2=USA', ...DESKTOP, scheme: 'light', js: `document.querySelector('.pp-sub summary').click()` },
  { name: 'finder', path: '/?layer=best&m=4&p=IND&f=1&fm=4&flo=20&fhi=30&fv=free.voa', ...DESKTOP, scheme: 'light' },
  { name: 'weather-twin', path: '/?layer=best&m=4&f=1&fw=JPN&fwa=4&fwb=10', ...DESKTOP, scheme: 'light', js: `document.querySelector('.f-twin').scrollIntoView()` },
  { name: 'nl-search', path: '/?layer=best&m=2&f=1', ...DESKTOP, scheme: 'light', js: TYPE },
  { name: 'nl-search-phone', path: '/?layer=best&m=2&f=1', ...PHONE, scheme: 'dark', js: TYPE },
  { name: 'drawer', path: '/?layer=best&m=4&c=JPN', ...DESKTOP, scheme: 'light' },
  { name: 'bottom-sheet', path: '/?layer=best&m=4&c=JPN', ...PHONE, scheme: 'light' },
  { name: 'country-page', path: '/country/aus/?m=10', ...DESKTOP, height: 1500, scheme: 'light' },
  { name: 'dark', path: '/?layer=temp&m=7&c=EGY', ...DESKTOP, scheme: 'dark' },
  { name: 'dark-phone', path: '/?layer=temp&m=7', ...PHONE, scheme: 'dark' },
];

async function shoot(s, port) {
  // A fresh profile per shot, so no saved theme or passport carries over.
  const profile = mkdtempSync(join(tmpdir(), 'wanderer-shot-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let page;
    for (let i = 0; i < 50 && !page; i++) {
      await sleep(200);
      page = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((t) => t.find((x) => x.type === 'page')).catch(() => null);
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      const done = pending.get(msg.id); // events have no id; only replies to our own requests resolve
      if (typeof done !== 'function') return;
      pending.delete(msg.id);
      done(msg);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
    await send('Emulation.setDeviceMetricsOverride', { width: s.width, height: s.height, deviceScaleFactor: s.scale, mobile: s.mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: s.mobile });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: s.scheme }] });
    await send('Page.navigate', { url: BASE + s.path });
    await sleep(4000); // map data, fly-to and drawer transitions
    if (s.js) { await send('Runtime.evaluate', { expression: s.js }); await sleep(1000); }
    const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 80 });
    writeFileSync(join(OUT, `${s.name}.webp`), Buffer.from(data, 'base64'));
    console.log(`${s.name}.webp  ${BASE}${s.path}`);
    ws.close();
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

const only = process.argv.slice(2);
for (const [i, s] of SHOTS.entries()) if (!only.length || only.includes(s.name)) await shoot(s, 9400 + i);
// The link-preview card is a build output, not a screenshot.
if (!only.length || only.includes('share-card')) copyFileSync('dist/og/jpn.png', join(OUT, 'share-card.png'));
