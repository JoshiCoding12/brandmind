// Daily scan budget, kept in Netlify Blobs.
//
// Netlify's own rate limiter (see each function's config) stops bursts. This
// adds the limits that need memory across a whole day:
//   - each visitor gets PER_IP_DAILY_LIMIT scans (default 5)
//   - the whole site gets DAILY_SCAN_LIMIT scans (default 100), a hard ceiling
//     on what a bad day can cost
//   - a scan's hand-off token can be analyzed at most MAX_TOKEN_USES times
//
// IP addresses are never stored. Each one is hashed with a secret salt and the
// date, so the keys change daily and can't be traced back to a visitor.
//
// These are soft limits: Blobs has no atomic increment, so two requests landing
// in the same instant can both read the old count. Netlify's per-minute limiter
// keeps that window small. If the store can't be reached, scans stop (fail
// closed) rather than run with no budget at all.

import { createHash } from 'node:crypto';
import { env, envInt, HttpError } from './http.mjs';
import { signingSecret } from './token.mjs';

export const MAX_TOKEN_USES = 3;

// ---- Store: Netlify Blobs in production, memory for local dev and tests -------
const memory = new Map();
const memoryStore = {
  async get(key) { return memory.has(key) ? JSON.parse(memory.get(key)) : null; },
  async setJSON(key, value) { memory.set(key, JSON.stringify(value)); },
};

let blobStore;
async function store() {
  if (env('SCAN_STORE') === 'memory') return memoryStore;
  if (!blobStore) {
    const { getStore } = await import('@netlify/blobs');
    blobStore = getStore({ name: 'scan-limits', consistency: 'strong' });
  }
  return blobStore;
}

/** Tests only: forget every count held in memory. */
export function resetMemoryStore() { memory.clear(); }

async function withStore(fn) {
  let s;
  try {
    s = await store();
    return await fn(s);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error('Scan limit store unavailable:', err?.message);
    throw new HttpError(503, 'limits_unavailable', 'Scans are briefly unavailable. Please try again in a few minutes.');
  }
}

const today = (now) => now.toISOString().slice(0, 10);

export function hashIp(ip, day) {
  const salt = env('RATE_LIMIT_SALT') || signingSecret() || 'brandmind';
  return createHash('sha256').update(`${salt}:${day}:${ip}`).digest('hex').slice(0, 32);
}

const count = (value) => (Number.isFinite(value) ? value : 0);

/**
 * Count one scan against the visitor's and the site's daily budget, or throw a
 * 429 HttpError if either is spent. Call before any money is spent.
 */
export function reserveScan(ip, { now = new Date() } = {}) {
  const perIp = envInt('PER_IP_DAILY_LIMIT', 5);
  const daily = envInt('DAILY_SCAN_LIMIT', 100);
  const day = today(now);
  const ipKey = `ip/${day}/${hashIp(ip, day)}`;
  const siteKey = `site/${day}`;

  return withStore(async (s) => {
    const [ipCount, siteCount] = (await Promise.all([s.get(ipKey, { type: 'json' }), s.get(siteKey, { type: 'json' })])).map(count);
    if (siteCount >= daily) {
      throw new HttpError(429, 'daily_limit', "Today's free scans have all been used. New scans open at midnight UTC. In the meantime, the sample report shows everything a scan produces.");
    }
    if (ipCount >= perIp) {
      throw new HttpError(429, 'visitor_limit', `You've used your ${perIp} free scans for today. Your saved reports are still here, and new scans open at midnight UTC.`);
    }
    await Promise.all([s.setJSON(ipKey, ipCount + 1), s.setJSON(siteKey, siteCount + 1)]);
    return { remaining: perIp - ipCount - 1 };
  });
}

/**
 * Record one analysis attempt for a hand-off token. A couple of retries are
 * allowed so a failed analysis doesn't cost the visitor a whole scan, but a
 * token can't be replayed to run unlimited paid analyses.
 */
export function claimToken(jti, { now = new Date() } = {}) {
  const key = `token/${today(now)}/${jti}`;
  return withStore(async (s) => {
    const uses = count(await s.get(key, { type: 'json' }));
    if (uses >= MAX_TOKEN_USES) {
      throw new HttpError(409, 'token_used', 'This scan has already been analyzed. Start a new scan to run it again.');
    }
    await s.setJSON(key, uses + 1);
  });
}
