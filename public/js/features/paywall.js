// Unlock panel shown over the premium sections when FLAGS.payments is true.
// TESTING MODE: the buttons unlock directly. To take real payments, swap the
// handlers in pages/report.js for Stripe Payment Links:
//   single: https://buy.stripe.com/YOUR_4_DOLLAR_LINK   (returns ?unlocked=1)
//   bundle: https://buy.stripe.com/YOUR_10_DOLLAR_LINK  (returns ?credits=3)

import { h } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PRICING } from '../config.js';

const FEATURES = [
  '3 prioritized AI improvement tips',
  'Full tone profile & brand associations',
  'Visibility by audience segment',
  'Name recognizability deep-dive',
  'All 8 raw AI responses',
  'Competitor confusion analysis',
  'Potential score projection',
  'Downloadable PDF report',
  'Saved to this browser, so it is never lost on a refresh',
];

export function unlockPanel({ industry, credits, onPay, onUseCredit, onBundle }) {
  const primary = credits > 0
    ? h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: onUseCredit },
      `Use 1 of your ${credits} credits`, icon('arrowRight'))
    : h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: onPay },
      `Unlock for $${PRICING.single}`, icon('arrowRight'));

  return h('aside', { class: 'unlock card', id: 'unlock', 'aria-labelledby': 'unlock-title' },
    h('div', { class: 'unlock__icon' }, icon('lock')),
    h('h2', { class: 'unlock__title', id: 'unlock-title' }, 'Unlock the full report'),
    h('p', { class: 'unlock__desc' }, 'See exactly why you scored this way and the precise steps to improve your AI visibility, for this brand, forever.'),
    h('ul', { class: 'unlock__features', role: 'list' }, FEATURES.map((f) => h('li', null, icon('check'), f))),
    h('p', { class: 'unlock__price' },
      h('span', { class: 'unlock__amount mono' }, `$${PRICING.single}`), ' one-time ',
      h('span', { class: 'muted' }, '· or 1 credit')),
    primary,
    h('p', { class: 'unlock__note' }, 'Less than a coffee. Takes effect instantly, and it is saved here, so it is never lost on a refresh.'),
    h('button', { class: 'unlock__bundle', type: 'button', onclick: onBundle },
      h('span', { class: 'badge badge--accent' }, 'Best value'),
      h('span', { class: 'unlock__bundle-text' },
        h('strong', null, `${PRICING.bundleCredits}-report bundle: $${PRICING.bundle}`),
        h('span', null, `Just $${(PRICING.bundle / PRICING.bundleCredits).toFixed(2)} per report. Scan 2 competitors too. Credits never expire.`)),
      icon('arrowRight')),
    h('p', { class: 'unlock__proof' }, `Brands across ${industry || 'every industry'} have unlocked their report.`));
}
