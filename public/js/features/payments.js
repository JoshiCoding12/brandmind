// Browser side of a payment. No keys and no prices are decided here:
//   1. POST /api/checkout -> a Stripe Checkout link for this report; we go there
//   2. Stripe sends the visitor back to report.html?id=…&session_id=…
//   3. POST /api/unlock   -> the server asks Stripe whether that session was
//      paid for this report, and only then returns the paid half
// The session id is also saved on the report before leaving, so a visitor who
// pays but never makes it back (closed tab, lost connection) is unlocked the
// next time they open the report.

import { mergePremium } from '../shared/premium.js';

export class PaymentError extends Error {
  constructor(message, { code = 'payment_failed', status = 0 } = {}) {
    super(message);
    this.name = 'PaymentError';
    this.code = code;
    this.status = status;
  }
}

async function post(path, body) {
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new PaymentError("Couldn't reach BrandMind. Check your connection and try again.", { code: 'network' });
  }
  let json = null;
  try { json = await res.json(); } catch { /* e.g. Netlify's plain-text 429 */ }
  if (!res.ok) {
    const message = res.status === 429
      ? 'Too many tries in a short time. Please wait a minute and try again.'
      : json?.error?.message || 'Something went wrong on our side. Please try again in a minute.';
    throw new PaymentError(message, { code: json?.error?.code || 'payment_failed', status: res.status });
  }
  return json ?? {};
}

/** Get a Checkout link for a locked report. plan: 'single' or 'bundle'. Resolves with { url, sessionId }. */
export async function createCheckout(record, plan = 'single') {
  const { url, sessionId } = await post('/api/checkout', { reportId: record.data?.report_id, returnId: record.id, plan });
  if (typeof url !== 'string') throw new PaymentError('Something went wrong on our side. Please try again in a minute.');
  return { url, sessionId: sessionId ?? null };
}

/**
 * Ask the server to confirm a payment (or spend a bundle credit).
 * Resolves with { data: the full report data, credits: bundle credits left, or undefined }.
 */
export async function unlockWith(record, sessionId) {
  const { data, credits } = await post('/api/unlock', { reportId: record.data?.report_id, sessionId });
  if (!data || typeof data !== 'object') throw new PaymentError('Something went wrong on our side. Please try again in a minute.');
  return { data: mergePremium(record.data, data), credits: Number.isInteger(credits) ? credits : undefined };
}
