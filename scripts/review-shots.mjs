#!/usr/bin/env node
// Screenshot the site at real viewport sizes and real scroll positions, for
// design review. Drives headless Chrome over the DevTools protocol (no
// dependencies), so phone widths are emulated properly (plain --window-size
// cannot go below ~500px) and scroll-linked effects are captured as a
// visitor sees them, frame by frame down the page.
//
// Needs the dev server: hugo server --port 1313.
//
// Usage: node scripts/review-shots.mjs OUT_DIR [--only=home,about] [--viewports=mobile,laptop]
// Writes OUT_DIR/<viewport>/<page>-<nn>.png and OUT_DIR/manifest.json.

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE || 'http://localhost:1313';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export const VIEWPORTS = {
  mobile:   { width: 390,  height: 844,  dpr: 2, mobile: true },
  laptop:   { width: 1280, height: 800,  dpr: 1, mobile: false },
  macbook:  { width: 1440, height: 900,  dpr: 1, mobile: false },
  desktop:  { width: 1920, height: 1080, dpr: 1, mobile: false },
  wide:     { width: 2560, height: 1440, dpr: 1, mobile: false },
};

// Scroll positions are in viewport heights. "tail" keeps stepping 0.85
// screens until the bottom of the page.
export const PAGES = {
  home:    { path: '/',                         stops: [0, 0.15, 0.3, 0.55, 0.8, 1.05, 1.3], tail: true },
  about:   { path: '/about/',                   stops: [0, 0.35, 0.7], tail: true },
  projects:{ path: '/projects/',                stops: [0], tail: true },
  project: { path: '/projects/faceby/',         stops: [0], tail: true, settle: 2600 },
  archive: { path: '/archive/',                 stops: [0], tail: true },
  recipes: { path: '/recipes/',                 stops: [0], tail: true },
  recipe:  { path: '/laksa/',                   stops: [0], tail: true },
  post:    { path: '/power-of-constraints/',    stops: [0], tail: true },
  notfound:{ path: '/no-such-page/',            stops: [0] },
};

const args = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const OUT = process.argv[2];
if (!OUT) { console.error('usage: node scripts/review-shots.mjs OUT_DIR [--only=home] [--viewports=mobile]'); process.exit(1); }
const only = args.only ? args.only.split(',') : Object.keys(PAGES);
const vps = args.viewports ? args.viewports.split(',') : Object.keys(VIEWPORTS);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'review-shots-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) ws = page.webSocketDebuggerUrl;
    } catch {}
  }
  if (!ws) throw new Error('Chrome did not start');
  const sock = new WebSocket(ws);
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
  let id = 0; const waiting = new Map(); const listeners = [];
  sock.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) { const { res, rej } = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
    else if (msg.method) listeners.forEach((f) => f(msg));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); sock.send(JSON.stringify({ id: i, method, params })); });
  const close = () => { try { sock.close(); } catch {} proc.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true }); };
  return { send, listeners, close };
}

const evaluate = async (send, expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

async function main() {
  const { send, listeners, close } = await launch();
  const consoleErrors = [];
  listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) consoleErrors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
  });
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  const manifest = { base: BASE, viewports: {}, pages: {}, consoleErrors: [] };
  try {
    for (const vpName of vps) {
      const vp = VIEWPORTS[vpName];
      manifest.viewports[vpName] = vp;
      await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr, mobile: vp.mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: vp.mobile });
      mkdirSync(join(OUT, vpName), { recursive: true });
      for (const name of only) {
        const pg = PAGES[name];
        consoleErrors.length = 0;
        await send('Page.navigate', { url: BASE + pg.path });
        await sleep(2500);
        await evaluate(send, 'document.fonts.ready.then(() => true)');
        // Give the WebGL drawing time for its first frame under SwiftShader.
        await evaluate(send, `new Promise(r => { const t0 = Date.now(); (function w(){ const c = document.querySelector('canvas'); if (!c || c.classList.contains('is-ready') || Date.now() - t0 > 12000) r(true); else setTimeout(w, 200); })(); })`);
        await sleep(600);
        const docH = await evaluate(send, 'document.documentElement.scrollHeight');
        const overflowX = await evaluate(send, 'document.documentElement.scrollWidth - innerWidth');
        const stops = [...pg.stops];
        if (pg.tail) { let s = stops[stops.length - 1]; while ((s + 0.85) * vp.height < docH - vp.height + 1) { s = +(s + 0.85).toFixed(2); stops.push(s); } stops.push('end'); }
        const shots = [];
        for (const [i, stop] of stops.entries()) {
          const y = stop === 'end' ? docH : Math.round(stop * vp.height);
          await evaluate(send, `window.scrollTo(0, ${y}); true`);
          // Let damped follows and the renderer settle. A story walkthrough runs a
          // cursor travel, click and slide (about 1.5s) after each scroll, so give
          // pages with one longer, or the frame catches it mid-slide.
          await sleep(pg.settle ?? 900);
          // Lazy images in view must finish loading and decoding, or a frame can
          // catch a blank cover or story step mid-load.
          await evaluate(send, `Promise.race([
            Promise.all([...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.bottom > -innerHeight && r.top < innerHeight * 2; })
              .map(i => i.complete && i.naturalWidth ? (i.decode ? i.decode().catch(() => {}) : 0) : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))),
            new Promise(r => setTimeout(r, 6000))]).then(() => true)`);
          const actualY = await evaluate(send, 'Math.round(scrollY)');
          const { data } = await send('Page.captureScreenshot', { format: 'png' });
          const file = join(vpName, `${name}-${String(i).padStart(2, '0')}.png`);
          writeFileSync(join(OUT, file), Buffer.from(data, 'base64'));
          shots.push({ file, scrollY: actualY, screens: +(actualY / vp.height).toFixed(2) });
        }
        manifest.pages[name] ??= { path: pg.path, byViewport: {} };
        manifest.pages[name].byViewport[vpName] = { docHeight: docH, horizontalOverflowPx: overflowX, shots, errors: [...consoleErrors] };
        console.log(`${vpName} ${name}: ${shots.length} shots${overflowX > 0 ? `, OVERFLOW ${overflowX}px` : ''}${consoleErrors.length ? `, ${consoleErrors.length} errors` : ''}`);
      }
    }
  } finally {
    writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
    close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
