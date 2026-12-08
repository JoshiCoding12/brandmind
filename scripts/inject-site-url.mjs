#!/usr/bin/env node
// Replaces the __SITE_URL__ placeholder in public/*.html with the real site URL,
// so canonical links and Open Graph tags (the LinkedIn preview) are absolute.
//
// Runs as the Netlify build command. Netlify sets URL to the site's primary URL
// (your custom domain once one is connected). Set SITE_URL to override it.
//
// It rewrites files in place, which is fine on Netlify's fresh build checkout.
// Locally it refuses to run unless you pass --force, so the placeholders in the
// repo aren't overwritten by accident.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PLACEHOLDER = '__SITE_URL__';
const publicDir = resolve(import.meta.dirname, '..', 'public');

const onNetlify = process.env.NETLIFY === 'true';
if (!onNetlify && !process.argv.includes('--force')) {
  console.log('Skipping: not a Netlify build. Pass --force to run locally.');
  process.exit(0);
}

const raw = process.env.SITE_URL || process.env.URL;
if (!raw) {
  console.error('No site URL. Set SITE_URL (or URL) to something like https://brandmind.example.');
  process.exit(1);
}

let siteUrl;
try {
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw new Error('use https');
  siteUrl = url.origin; // no trailing slash, no path
} catch (err) {
  console.error(`Invalid site URL "${raw}": ${err.message}`);
  process.exit(1);
}

let changed = 0;
for (const name of readdirSync(publicDir).filter((f) => f.endsWith('.html'))) {
  const file = join(publicDir, name);
  const html = readFileSync(file, 'utf8');
  if (!html.includes(PLACEHOLDER)) continue;
  writeFileSync(file, html.replaceAll(PLACEHOLDER, siteUrl));
  changed++;
  console.log(`  ${name}`);
}
console.log(`Set site URL to ${siteUrl} in ${changed} file(s).`);
