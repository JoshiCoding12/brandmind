// Regenerates the README screenshots in docs/screenshots with headless Chrome,
// driven over the DevTools protocol: real device emulation, reduced motion (so
// no animation is caught half-way), and crops to a single report section.
//
// Start both servers first, in two terminals:
//   npm run dev:mock                                  (the site, port 5173)
//   node scripts/dev-server.mjs legacy 5501           (the original, port 5501)
// then: npm run screenshots
// Only some? Pass part of a file name: npm run screenshots -- after
// (that one doesn't need the original running).
// Set CHROME_PATH if Chrome isn't in its usual place.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const outDir = resolve(import.meta.dirname, '..', 'docs', 'screenshots');
mkdirSync(outDir, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'brandmind-shots-'));

const CHROME = process.env.CHROME_PATH || {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] || 'google-chrome';
if (CHROME.includes('/') && !existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}. Set CHROME_PATH.`);

const PORT = 9339;
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i += 1) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
}
if (!target) throw new Error('Chrome did not start');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const waiters = [];
ws.addEventListener('message', ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method) waiters.filter((w) => w.method === msg.method).forEach((w) => w.resolve(msg.params));
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  id += 1;
  pending.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const once = (method) => new Promise((resolve) => {
  const w = { method, resolve: (p) => { waiters.splice(waiters.indexOf(w), 1); resolve(p); } };
  waiters.push(w);
});
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;

await send('Page.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
const MOBILE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };

/** Clip from one element's top to another's bottom, full page width, in page coordinates. */
const sectionClip = (fromSel, toSel, pad = 32) => `(() => {
  const a = document.querySelector(${JSON.stringify(fromSel)}).getBoundingClientRect();
  const b = document.querySelector(${JSON.stringify(toSel)}).getBoundingClientRect();
  return { x: a.left - ${pad}, y: a.top + scrollY - ${pad}, width: a.width + ${pad * 2}, height: b.bottom - a.top + ${pad * 2}, scale: 1 };
})()`;

const shots = [
  { name: 'before-home-desktop.png', url: 'http://localhost:5501/', device: DESKTOP },
  { name: 'after-home-desktop.png', url: 'http://localhost:5173/', device: DESKTOP },
  { name: 'before-home-mobile.png', url: 'http://localhost:5501/', device: MOBILE },
  { name: 'after-home-mobile.png', url: 'http://localhost:5173/', device: MOBILE },
  { name: 'after-report-desktop.png', url: 'http://localhost:5173/report.html?sample=1', device: DESKTOP },
  // #score opens the "How it's scored" tab at the breakdown.
  { name: 'after-score-breakdown.png', url: 'http://localhost:5173/report.html?sample=1#score', device: DESKTOP, clip: sectionClip('#score', '#score .section-note') },
  { name: 'after-report-mobile.png', url: 'http://localhost:5173/report.html?sample=1', device: MOBILE },
];

const only = process.argv[2];
for (const shot of shots.filter((s) => !only || s.name.includes(only))) {
  await send('Emulation.setDeviceMetricsOverride', shot.device);
  // Go through a blank page: a URL that differs from the last one only by its
  // #hash would be a same-document navigation, with no load event to wait for.
  let loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url: 'about:blank' });
  await loaded;
  loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url: shot.url });
  await loaded;
  await sleep(1500); // fonts, module scripts and the first render
  const clip = shot.clip ? await evaluate(shot.clip) : undefined;
  const { data } = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip, captureBeyondViewport: true } : {}) });
  writeFileSync(join(outDir, shot.name), Buffer.from(data, 'base64'));
  console.log(shot.name, `${Math.round((data.length * 0.75) / 1024)} KB`, clip ? `clip ${Math.round(clip.width)}x${Math.round(clip.height)}` : '');
}

ws.close();
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
