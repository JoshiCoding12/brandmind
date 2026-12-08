// Zero-dependency local server: serves the static site and runs the Netlify
// Functions in netlify/functions on their configured paths, so the whole scan
// can be tested without the Netlify CLI.
//
//   node scripts/dev-server.mjs [root] [port] [--mock] [--flaky]
//
// --mock answers scans with canned data (no OpenAI key, no cost) and fakes the
// Stripe payment (no Stripe key, no charge), and allows 50 scans a day instead
// of 1. --flaky (with --mock) makes two questions fail once, to watch the
// retries. Without --mock, put OPENAI_API_KEY (and STRIPE_SECRET_KEY, a test
// key, for payments) in a .env file (see .env.example).
// /js/runtime-config.js is generated from the same settings on every request,
// as the Netlify build does once per deploy.
// The headers in <root>/_headers (CSP and friends) are applied to static files,
// as Netlify does, except Cache-Control: locally nothing is cached.
// Not emulated here: Netlify's per-minute rate limiter. The daily limits run
// against an in-memory store that resets when the server restarts.

import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runtimeConfigSource } from './write-runtime-config.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [rootArg, portArg] = args.filter((a) => !a.startsWith('--'));
const root = resolve(rootArg || 'public');
const port = Number(portArg || 5173);

if (existsSync('.env')) process.loadEnvFile('.env');
if (flags.has('--mock')) {
  process.env.SCAN_MODE = 'mock';
  process.env.PAYMENTS_MODE ??= 'mock';
  process.env.PER_IP_DAILY_LIMIT ??= '50';
}
if (flags.has('--flaky')) process.env.SCAN_MOCK_FLAKY = '1';
process.env.SCAN_STORE ??= 'memory';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

// ---- _headers: "path pattern" lines, each followed by indented "Name: value" lines ----
function loadHeaderRules(file) {
  if (!existsSync(file)) return [];
  const rules = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      // A path pattern: "*" matches anything, everything else is literal.
      const pattern = line.trim().split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
      rules.push({ test: new RegExp(`^${pattern}$`), headers: {} });
    } else if (rules.length) {
      const at = line.indexOf(':');
      const name = line.slice(0, at).trim();
      if (name.toLowerCase() !== 'cache-control') rules.at(-1).headers[name] = line.slice(at + 1).trim();
    }
  }
  return rules;
}

const headerRules = loadHeaderRules(join(root, '_headers'));
const staticHeaders = (pathname) => Object.assign({}, ...headerRules.filter((r) => r.test.test(pathname)).map((r) => r.headers));

// ---- Functions: map each function's config.path to its handler ---------------
const functions = new Map();
const fnDir = resolve('netlify/functions');
if (existsSync(fnDir)) {
  for (const name of await readdir(fnDir)) {
    if (!/\.m?js$/.test(name)) continue;
    const mod = await import(pathToFileURL(join(fnDir, name)).href);
    if (mod.config?.path && typeof mod.default === 'function') functions.set(mod.config.path, mod.default);
  }
}

const MAX_BODY = 256 * 1024;

async function runFunction(handler, req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) { res.writeHead(413).end(); return; }
    chunks.push(chunk);
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }
  const request = new Request(new URL(req.url, `http://${req.headers.host}`), {
    method: req.method,
    headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });

  const response = await handler(request, { ip: req.socket.remoteAddress || '127.0.0.1' });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) {
    for await (const chunk of response.body) res.write(chunk); // keeps NDJSON streaming live
  }
  res.end();
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  const handler = functions.get(pathname);
  if (handler) {
    try {
      await runFunction(handler, req, res);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
    return;
  }

  if (pathname === '/js/runtime-config.js') {
    res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' }).end(runtimeConfigSource());
    return;
  }

  let path = decodeURIComponent(pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  const security = staticHeaders(pathname);
  try {
    if (path === '/_headers') throw new Error('not served'); // Netlify keeps this file private too
    const body = await readFile(file);
    res.writeHead(200, { ...security, 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    const notFound = await readFile(join(root, '404.html')).catch(() => 'Not found');
    res.writeHead(404, { ...security, 'Content-Type': 'text/html; charset=utf-8' }).end(notFound);
  }
}).listen(port, () => {
  const scans = process.env.SCAN_MODE === 'mock' ? (process.env.SCAN_MOCK_FLAKY === '1' ? 'mock scans, flaky' : 'mock scans') : process.env.OPENAI_API_KEY ? 'live scans' : 'scans off (no OPENAI_API_KEY)';
  const pay = process.env.STRIPE_SECRET_KEY ? 'Stripe payments' : process.env.PAYMENTS_MODE === 'mock' ? 'mock payments' : 'payments off';
  const mode = `${scans}, ${pay}`;
  console.log(`Serving ${root} at http://localhost:${port}  [${[...functions.keys()].join(', ') || 'no functions'}; ${mode}]`);
});
