// Browser storage for saved reports, the scan cache and hand-offs between pages.
// Reports live in localStorage, so reopening one costs no API calls.

import { LIMITS } from '../config.js';
import { clampScore } from './format.js';

const REPORTS_KEY = 'bm_reports_v2';
const LEGACY_REPORTS_KEY = 'bm_saved_reports';
const PENDING_SCAN_KEY = 'bm_pending_scan';

const readJSON = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const newId = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`)
    .replaceAll('-', '')
    .slice(0, 12);

export const reportKey = (brand, industry) =>
  `${String(brand).trim().toLowerCase()}__${String(industry ?? '').trim().toLowerCase()}`;

/** Bring reports saved by the original single-file version across, once. */
function migrateLegacy() {
  const legacy = readJSON(LEGACY_REPORTS_KEY, null);
  if (!Array.isArray(legacy) || legacy.length === 0) return [];
  const migrated = legacy
    .filter((r) => r && r.brand && r.data)
    .map((r) => ({
      id: newId(),
      key: reportKey(r.brand, r.industry),
      brand: r.brand,
      industry: r.industry || '',
      score: clampScore(r.score ?? r.data.visibility_score),
      ts: Number(r.ts) || Date.now(),
      unlocked: true,
      data: r.data,
    }));
  try {
    localStorage.setItem(REPORTS_KEY, JSON.stringify(migrated));
    localStorage.removeItem(LEGACY_REPORTS_KEY);
  } catch { /* keep legacy copy if we can't write */ }
  return migrated;
}

export function listReports() {
  const reports = readJSON(REPORTS_KEY, null);
  if (Array.isArray(reports)) return reports;
  return migrateLegacy();
}

export function getReport(id) {
  return listReports().find((r) => r.id === id) ?? null;
}

function writeReports(reports) {
  // If storage is full, drop the oldest reports until it fits.
  let list = reports.slice(0, LIMITS.savedReportsMax);
  while (list.length) {
    try {
      localStorage.setItem(REPORTS_KEY, JSON.stringify(list));
      return true;
    } catch {
      list = list.slice(0, -1);
    }
  }
  return false;
}

/**
 * Save a finished scan. A rescan of the same brand + industry replaces the old
 * entry instead of duplicating it, except that a free (locked) rescan never
 * replaces a full report, so a paid report is never lost. Returns the saved
 * record, or null.
 */
export function saveReport({ brand, industry, data, unlocked = true }) {
  const key = reportKey(brand, industry);
  const record = {
    id: newId(),
    key,
    brand: String(brand).trim(),
    industry: String(industry ?? '').trim(),
    score: clampScore(data?.visibility_score),
    ts: Date.now(),
    unlocked,
    data,
  };
  const keepFull = (r) => data?.locked && r.unlocked && !r.data?.locked;
  const others = listReports().filter((r) => r.key !== key || keepFull(r));
  return writeReports([record, ...others]) ? record : null;
}

/** Update fields on a saved report without touching its date or position. */
export function updateReport(id, patch) {
  const reports = listReports();
  const i = reports.findIndex((r) => r.id === id);
  if (i === -1) return null;
  reports[i] = { ...reports[i], ...patch };
  writeReports(reports);
  return reports[i];
}

/** Delete a report. Returns { record, index } so the caller can offer Undo. */
export function deleteReport(id) {
  const reports = listReports();
  const index = reports.findIndex((r) => r.id === id);
  if (index === -1) return null;
  const [record] = reports.splice(index, 1);
  writeReports(reports);
  return { record, index };
}

/** Put a deleted report back where it was (Undo). */
export function restoreReport({ record, index }) {
  const reports = listReports().filter((r) => r.id !== record.id);
  reports.splice(Math.min(index, reports.length), 0, record);
  writeReports(reports);
}

// ---- Hand-off between pages (e.g. "Scan a competitor" on the report page) ----
export function setPendingScan(scan) {
  try { sessionStorage.setItem(PENDING_SCAN_KEY, JSON.stringify(scan)); } catch { /* ignore */ }
}
export function takePendingScan() {
  try {
    const raw = sessionStorage.getItem(PENDING_SCAN_KEY);
    sessionStorage.removeItem(PENDING_SCAN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ---- Scan cache: reuse a result for the same brand + industry for 60 min ----
const CACHE_TTL_MS = 60 * 60 * 1000;
const cacheKey = (brand, industry) => `bm_cache_${reportKey(brand, industry).replace(/\s+/g, '_')}`;

export function getCachedScan(brand, industry) {
  const entry = readJSON(cacheKey(brand, industry), null);
  if (!entry || Date.now() - entry.ts > CACHE_TTL_MS) return null;
  return entry.data;
}
export function setCachedScan(brand, industry, data) {
  try { localStorage.setItem(cacheKey(brand, industry), JSON.stringify({ ts: Date.now(), data })); } catch { /* ignore */ }
}

// ---- Client-side cooldown (a courtesy only; real limits live on the server) --
const COOLDOWN_MS = 90 * 1000;
export function cooldownRemaining() {
  const last = Number(localStorage.getItem('bm_last_scan') || 0);
  return Math.max(0, Math.ceil((COOLDOWN_MS - (Date.now() - last)) / 1000));
}
export function markScanTime() {
  try { localStorage.setItem('bm_last_scan', String(Date.now())); } catch { /* ignore */ }
}
