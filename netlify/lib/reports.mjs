// Where the paid half of each report waits until it is paid for.
//
// When payments are on, a finished report is split (public/js/shared/premium.js).
// The browser gets the free half plus a random report id; the paid half stays
// here, in Netlify Blobs, under that id. /api/unlock hands it over only after
// Stripe confirms a payment for that exact id, so nothing paid ever reaches
// the browser early, and there is no flag a visitor could flip to unlock it.

import { randomUUID } from 'node:crypto';
import { hasPremium, splitReport } from '../../public/js/shared/premium.js';
import { paymentConfig } from './payments.mjs';
import { namedStore } from './store.mjs';

const REPORT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isReportId = (id) => typeof id === 'string' && REPORT_ID.test(id);

const premiumKey = (id) => `premium/${id}`;
const paidKey = (id) => `paid/${id}`;

/**
 * Turn finished report data into what the browser receives. With payments on
 * (and something worth selling), that is the free half with a report id; the
 * paid half is stored. Otherwise it is the whole report.
 *
 * If the store can't be written, the visitor gets the whole report free rather
 * than paying for something that couldn't be delivered.
 */
export async function publishReport(data, { brand, industry } = {}, config = paymentConfig()) {
  if (!config.enabled || !hasPremium(data)) return data;
  const { free, premium } = splitReport(data);
  const reportId = randomUUID();
  try {
    const store = await namedStore('reports');
    await store.setJSON(premiumKey(reportId), { premium, brand, industry, createdAt: Date.now() });
  } catch (err) {
    console.error('reports: could not store the paid half, sending the whole report:', err?.message);
    return data;
  }
  return { ...free, report_id: reportId };
}

/** The stored entry for a report id: { premium, brand, industry, createdAt }, or null. */
export async function readStoredReport(reportId) {
  if (!isReportId(reportId)) return null;
  const store = await namedStore('reports');
  return store.get(premiumKey(reportId), { type: 'json' });
}

/** The Checkout session that paid for a report, if any. */
export async function readPayment(reportId) {
  const store = await namedStore('reports');
  return store.get(paidKey(reportId), { type: 'json' });
}

export async function recordPayment(reportId, sessionId, { now = Date.now() } = {}) {
  const store = await namedStore('reports');
  await store.setJSON(paidKey(reportId), { sessionId, paidAt: now });
}

// ---- Bundle credits -----------------------------------------------------------
// A bundle payment is a pass for BUNDLE_SIZE reports. The pass is the Checkout
// session itself: the server remembers which reports it has unlocked, so the
// browser holds nothing it could edit to get more. (Blobs has no atomic update,
// so two unlocks in the same instant could both use the last credit. That is
// the same soft-limit trade-off as the daily scan counts.)

const passKey = (sessionId) => `pass/${sessionId}`;

/** { size, used: [reportId…] } for a bundle session, or null before its first use. */
export async function readPass(sessionId) {
  const store = await namedStore('reports');
  return store.get(passKey(sessionId), { type: 'json' });
}

export async function writePass(sessionId, pass) {
  const store = await namedStore('reports');
  await store.setJSON(passKey(sessionId), pass);
}
