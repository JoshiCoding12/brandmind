#!/usr/bin/env node
// Renders the PNG brand assets from the HTML templates in scripts/assets/
// using a locally installed Chromium browser (Chrome or Edge) in headless mode.
//
//   node scripts/render-assets.mjs
//
// Set BROWSER=/path/to/chrome to choose the browser. Outputs go to public/assets/.
// The PNGs are committed, so this only needs to run when the design changes.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'public', 'assets');

const CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const browser = CANDIDATES.find((p) => existsSync(p));
if (!browser) {
  console.error('No Chrome or Edge found. Set BROWSER=/path/to/browser and try again.');
  process.exit(1);
}

const template = (name, query = '') => `${pathToFileURL(join(root, 'scripts', 'assets', name)).href}${query}`;

const JOBS = [
  { file: 'og.png', url: template('og.html'), width: 1200, height: 630, transparent: false },
  { file: 'apple-touch-icon.png', url: template('icon.html', '?size=180&square'), width: 180, height: 180, transparent: false },
  { file: 'favicon-32.png', url: template('icon.html', '?size=32'), width: 32, height: 32, transparent: true },
];

const profile = mkdtempSync(join(tmpdir(), 'bm-render-'));
let failed = false;

for (const job of JOBS) {
  const target = join(out, job.file);
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--hide-scrollbars',
    `--user-data-dir=${profile}`,
    `--window-size=${job.width},${job.height}`,
    '--force-device-scale-factor=1',
    '--virtual-time-budget=6000', // give web fonts time to load
    job.transparent && '--default-background-color=00000000',
    `--screenshot=${target}`,
    job.url,
  ].filter(Boolean);

  const result = spawnSync(browser, args, { stdio: 'ignore', timeout: 60_000 });
  const ok = result.status === 0 && existsSync(target);
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${job.file} (${job.width}x${job.height})${ok ? `  ${statSync(target).size} bytes` : ''}`);
}

rmSync(profile, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
