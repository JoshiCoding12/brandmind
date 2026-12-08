// Payments through Stripe Checkout. Two things can be bought:
//   single  one full report ($4 by default)
//   bundle  three full reports ($10 by default): this one now, and two
//           credits to unlock any later report without paying again
//
// Switched on by STRIPE_SECRET_KEY. With no key, payments are off and every
// report is complete and free, exactly as before. PAYMENTS_MODE=mock (set by
// the local dev server's --mock flag) fakes a successful payment so the whole
// flow can be clicked through without Stripe. It only works with the in-memory
// store, which only the local dev server and the tests use, so setting it on a
// real deploy by mistake can never give reports away.
//
// Plain fetch against Stripe's REST API, no SDK: two calls, both visible here.
//   POST /v1/checkout/sessions        start a payment
//   GET  /v1/checkout/sessions/{id}   confirm it was paid before releasing anything

import { env, envInt } from './http.mjs';
import { perIpDailyLimit } from './limits.mjs';

const STRIPE_API = 'https://api.stripe.com/v1';
const TIMEOUT_MS = 10_000;
export const PLANS = Object.freeze(['single', 'bundle']);

export function paymentConfig() {
  const secretKey = env('STRIPE_SECRET_KEY');
  const mock = !secretKey && env('PAYMENTS_MODE') === 'mock' && env('SCAN_STORE') === 'memory';
  const bundleSize = envInt('BUNDLE_SIZE', 3); // 0 turns the bundle off
  return {
    enabled: Boolean(secretKey) || mock,
    mock,
    secretKey,
    currency: 'usd',
    // Stripe's minimum charge is 50 cents.
    priceCents: Math.max(50, envInt('PRICE_CENTS', 400)),
    bundleCents: Math.max(50, envInt('BUNDLE_PRICE_CENTS', 1000)),
    bundleSize: bundleSize >= 2 ? bundleSize : 0,
  };
}

/**
 * The few settings the browser needs, written to public/js/runtime-config.js
 * at build time (scripts/write-runtime-config.mjs) and served live by the dev
 * server. Never includes a key.
 */
export function runtimeConfig() {
  const p = paymentConfig();
  return {
    payments: p.enabled,
    price: p.priceCents / 100,
    bundlePrice: p.bundleSize ? p.bundleCents / 100 : null,
    bundleSize: p.bundleSize,
    freeScansPerDay: perIpDailyLimit(),
  };
}

export class PaymentError extends Error {
  constructor(message, { status = 0 } = {}) {
    super(message);
    this.name = 'PaymentError';
    this.status = status;
  }
}

/** Stripe wants form encoding with bracketed keys: line_items[0][quantity]=1. */
export function formEncode(obj, prefix = '', out = new URLSearchParams()) {
  for (const [key, value] of Object.entries(obj)) {
    if (value == null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (typeof value === 'object') formEncode(value, name, out);
    else out.append(name, String(value));
  }
  return out;
}

async function stripe(path, { method = 'GET', body, secretKey }) {
  let res;
  try {
    res = await fetch(`${STRIPE_API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${secretKey}`,
        ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: body ? formEncode(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new PaymentError(`Stripe could not be reached (${err?.name ?? 'network error'})`);
  }
  let json = null;
  try { json = await res.json(); } catch { /* handled below */ }
  if (!res.ok || !json) {
    // Stripe's own message, never the key (it is only ever in the header).
    throw new PaymentError(`Stripe ${res.status}: ${json?.error?.message ?? 'no details'}`, { status: res.status });
  }
  return json;
}

function product(plan, brand, config) {
  if (plan === 'bundle') {
    return {
      cents: config.bundleCents,
      name: `BrandMind: ${config.bundleSize} full reports`,
      description: `The full report for ${brand} now, plus ${config.bundleSize - 1} credits to unlock any later report.`,
    };
  }
  return {
    cents: config.priceCents,
    name: `BrandMind full report: ${brand}`,
    description: 'Every fix, the competitors AI names, a verdict on each answer and all eight raw AI answers.',
  };
}

/** Start a Checkout payment. Returns { id, url }. */
export async function createCheckoutSession({ reportId, brand, plan = 'single', successUrl, cancelUrl }, config = paymentConfig()) {
  if (config.mock) {
    const id = `mock_${plan}_${reportId}`;
    return { id, url: successUrl.replace('{CHECKOUT_SESSION_ID}', id) };
  }
  const item = product(plan, brand, config);
  const session = await stripe('/checkout/sessions', {
    method: 'POST',
    secretKey: config.secretKey,
    body: {
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: config.currency,
          unit_amount: item.cents,
          product_data: { name: item.name.slice(0, 120), description: item.description.slice(0, 300) },
        },
      }],
      client_reference_id: reportId,
      metadata: { report_id: reportId, plan },
      payment_intent_data: { metadata: { report_id: reportId, plan } },
      success_url: successUrl,
      cancel_url: cancelUrl,
    },
  });
  if (typeof session?.url !== 'string' || !session.url.startsWith('https://')) {
    throw new PaymentError('Stripe did not return a checkout link');
  }
  return { id: session.id, url: session.url };
}

/**
 * What Stripe says about a Checkout session: whether it was paid, which report
 * it was started from, and what was bought.
 * @returns {Promise<{ paid: boolean, reportId: string|null, plan: 'single'|'bundle' }>}
 */
export async function readCheckoutSession(sessionId, config = paymentConfig()) {
  if (config.mock) {
    const [, plan, reportId] = /^mock_(single|bundle)_(.+)$/.exec(sessionId) ?? [];
    return { paid: Boolean(plan), reportId: reportId ?? null, plan: plan ?? 'single' };
  }
  // A mock id means nothing to real Stripe: refuse it here instead of asking.
  if (!sessionId.startsWith('cs_')) return { paid: false, reportId: null, plan: 'single' };
  const session = await stripe(`/checkout/sessions/${encodeURIComponent(sessionId)}`, { secretKey: config.secretKey });
  const reportId = session?.metadata?.report_id ?? null;
  return {
    paid: session?.payment_status === 'paid' && reportId !== null && session?.client_reference_id === reportId,
    reportId,
    plan: session?.metadata?.plan === 'bundle' ? 'bundle' : 'single',
  };
}
