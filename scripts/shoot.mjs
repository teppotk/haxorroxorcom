// Full-page screenshots of the local build at real phone, tablet and desktop widths,
// using headless Chrome over the DevTools protocol (no packages; Node 22+).
//
//   python3 -m http.server 8765 --bind 127.0.0.1 --directory _site   # in another shell
//   node scripts/shoot.mjs <out-dir> <url> [<url> ...]
//
// Writes <out-dir>/<page>-<width>.png. Set CHROME to override the browser path.

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const [out, ...urls] = process.argv.slice(2);
if (!out || !urls.length) { console.error('usage: node scripts/shoot.mjs <out-dir> <url> [...]'); process.exit(2); }
const SIZES = [[1440, 900, 1], [1024, 768, 1], [768, 1024, 1], [390, 844, 2]];
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

await fs.mkdir(out, { recursive: true });
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'hxr-shoot-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const port = await new Promise((res, rej) => {
  chrome.stderr.on('data', (d) => { const m = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(String(d)); if (m) res(m[1]); });
  setTimeout(() => rej(new Error('Chrome did not start')), 15000);
});

try {
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0; const waiting = new Map(); const events = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else if (m.method) events.push(m.method);
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await send('Page.enable');
  await send('Runtime.enable');

  for (const url of urls) {
    const name = (new URL(url).pathname.replace(/^\/|\/$/g, '').replace(/\//g, '_')) || 'home';
    for (const [w, h, scale] of SIZES) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: w < 640 });
      events.length = 0;
      await send('Page.navigate', { url });
      for (let i = 0; i < 100 && !events.includes('Page.loadEventFired'); i++) await sleep(100);
      // load lazy images too, so the full-page shot shows every picture
      await send('Runtime.evaluate', { expression: "document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; })" });
      await sleep(1800); // let the hero entrance finish and the images arrive
      const { result } = await send('Runtime.evaluate', { expression: 'JSON.stringify({h: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth})', returnByValue: true });
      const m = JSON.parse(result.value);
      if (m.sw > w) console.warn(`  ${name} @${w}: page scrolls sideways (${m.sw}px wide)`);
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(m.h, 12000), scale: 1 } });
      await fs.writeFile(path.join(out, `${name}-${w}.png`), Buffer.from(shot.data, 'base64'));
      console.log(`${name}-${w}.png  (${m.h}px tall)`);
    }
  }
  ws.close();
} finally {
  chrome.kill();
  await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
}
