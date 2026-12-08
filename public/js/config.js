// Product settings. Whether payments are on, and the price, come from the
// site's environment variables through runtime-config.js (written at build
// time), so the pages and the server always agree. The paywall itself is
// enforced by the server: the paid half of a report never reaches the
// browser until Stripe confirms the payment.

import { RUNTIME } from './runtime-config.js';

export const FLAGS = Object.freeze({
  payments: Boolean(RUNTIME.payments),
});

export const PRICING = Object.freeze({
  single: Number(RUNTIME.price) || 4,
  bundle: Number(RUNTIME.bundlePrice) || null, // null: no bundle offered
  bundleSize: Number(RUNTIME.bundleSize) || 0,
  freeScansPerDay: Number(RUNTIME.freeScansPerDay) || 1,
});

/** "$4" or "$4.50". */
export const money = (p) => '$' + (Number.isInteger(p) ? String(p) : p.toFixed(2));
export const priceLabel = () => money(PRICING.single);

export const LIMITS = Object.freeze({
  savedReportsMax: 20,
});

// Who built this. Links left empty are simply not shown: fill in the ones you
// want on the About page (full https:// URLs).
export const AUTHOR = Object.freeze({
  name: 'Joshua Lujan',
  role: 'AI integration and automation developer',
  links: Object.freeze({
    github: '',
    linkedin: '',
    portfolio: '',
  }),
});
