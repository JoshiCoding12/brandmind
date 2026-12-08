// Checks on the site's files themselves: the security headers really cover
// the pages, client code has no HTML-injection sinks, and every local file a
// page links to exists. These catch mistakes a code review can easily miss.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import answersFn, { config as answersConfig } from '../netlify/functions/scan-answers.mjs';
import { config as analyzeConfig } from '../netlify/functions/scan-analyze.mjs';
import { config as checkoutConfig } from '../netlify/functions/checkout.mjs';
import { config as unlockConfig } from '../netlify/functions/unlock.mjs';

const root = resolve(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (...parts) => readFileSync(join(...parts), 'utf8');

const pages = readdirSync(pub).filter((f) => f.endsWith('.html')).map((name) => ({ name, html: read(pub, name) }));

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/** Header values for the "/*" rule in public/_headers. */
function siteHeaders() {
  const headers = {};
  let inAll = false;
  for (const line of read(pub, '_headers').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { inAll = line.trim() === '/*'; continue; }
    if (inAll) {
      const at = line.indexOf(':');
      headers[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim();
    }
  }
  return headers;
}

test('every page is covered by the security headers', () => {
  const h = siteHeaders();
  for (const name of ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'strict-transport-security']) {
    assert.ok(h[name], `missing ${name}`);
  }
  assert.match(h['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(h['content-security-policy'], /object-src 'none'/);
  assert.doesNotMatch(h['content-security-policy'], /unsafe-inline|unsafe-eval/);
});

test("every inline script is allowed by its hash in the CSP, and nothing else inline is used", () => {
  const csp = siteHeaders()['content-security-policy'];
  for (const { name, html } of pages) {
    for (const [, body] of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
      assert.ok(csp.includes(hash), `${name}: inline script not in the CSP (${hash})`);
    }
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${name}: inline event handler`);
    assert.doesNotMatch(html, /\sstyle\s*=/i, `${name}: inline style attribute`);
  }
});

test('client code never writes HTML strings, except the fixed icon set', () => {
  const sinks = /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(/;
  const allowed = new Set([join(pub, 'js', 'lib', 'icons.js')]); // inserts only its own constant SVG paths
  for (const file of walk(join(pub, 'js')).filter((f) => f.endsWith('.js'))) {
    if (allowed.has(file)) continue;
    assert.doesNotMatch(read(file), sinks, file);
  }
});

test('every local stylesheet, script, image and icon a page references exists', () => {
  for (const { name, html } of pages) {
    for (const [, ref] of html.matchAll(/\b(?:href|src)="(\/[^"#?]*)/g)) {
      if (ref.endsWith('/')) continue; // page links like "/" are served as index.html
      assert.ok(existsSync(join(pub, ref)), `${name} links to a missing file: ${ref}`);
    }
  }
});

test('the browser calls the same API paths the functions are deployed on', () => {
  const pipeline = read(pub, 'js', 'lib', 'pipeline.js');
  for (const { path } of [answersConfig, analyzeConfig]) assert.ok(pipeline.includes(`'${path}'`), path);
  assert.equal(typeof answersFn, 'function');
});

test('the browser calls the same payment paths the functions are deployed on', () => {
  const payments = read(pub, 'js', 'features', 'payments.js');
  for (const { path } of [checkoutConfig, unlockConfig]) assert.ok(payments.includes(`'${path}'`), path);
});

test('no secret-looking strings (OpenAI or Stripe keys) are committed in the site or functions', () => {
  const files = [...walk(pub), ...walk(join(root, 'netlify'))].filter((f) => /\.(m?js|html|css|json)$/.test(f));
  for (const file of files) assert.doesNotMatch(read(file), /\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{20,}|[sr]k_live_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,})/, file);
});
