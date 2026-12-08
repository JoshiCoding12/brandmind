// Shared result cache: a finished report is kept for SCAN_CACHE_HOURS
// (default 24), so the next scan of the same brand and industry, by anyone,
// is answered instantly at no cost and doesn't use up a free scan.
//
// Only successful, real (non-mock) reports are stored, so a failure can never
// be served from the cache. The cache is an optimization: if Blobs is down it
// is skipped (fails open), unlike the daily limits.

import { createHash } from 'node:crypto';
import { envInt } from './http.mjs';
import { namedStore } from './store.mjs';

// Bump when the stored report shape changes, so old entries are ignored.
const VERSION = 'v3';

const ttlMs = () => envInt('SCAN_CACHE_HOURS', 24) * 60 * 60 * 1000;

export function cacheKey(brand, industry) {
  const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const hash = createHash('sha256').update(`${VERSION}|${norm(brand)}|${norm(industry)}`).digest('hex');
  return `report/${hash.slice(0, 40)}`;
}

export async function readCachedReport(brand, industry, { now = Date.now() } = {}) {
  if (ttlMs() === 0) return null;
  try {
    const store = await namedStore('scan-cache');
    const entry = await store.get(cacheKey(brand, industry), { type: 'json' });
    if (!entry?.data || typeof entry.savedAt !== 'number' || now - entry.savedAt > ttlMs()) return null;
    return entry.data;
  } catch (err) {
    console.warn('Result cache unavailable (read):', err?.message);
    return null;
  }
}

export async function writeCachedReport(brand, industry, data, { now = Date.now() } = {}) {
  if (ttlMs() === 0 || data?.mock) return;
  try {
    const store = await namedStore('scan-cache');
    await store.setJSON(cacheKey(brand, industry), { savedAt: now, data });
  } catch (err) {
    console.warn('Result cache unavailable (write):', err?.message);
  }
}
