// The unlock panel on a locked report. What it lists comes from the report's
// own premium_summary, so it only promises what this scan actually found.
// Paying goes through Stripe Checkout (features/payments.js); a bundle credit
// is spent on the server, which counts what's left.

import { h } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { PRICING, money, priceLabel } from '../config.js';

function features(inside = {}) {
  const n = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);
  return [
    `${n(inside.fixes, 5)} prioritized fixes, each rated for impact and effort`,
    inside.competitors > 0 && `The ${inside.competitors === 1 ? 'competitor' : `${inside.competitors} competitors`} AI names besides you`,
    inside.confusion && 'The brand AI confuses you with',
    'A verdict on each of the eight answers, and every answer word for word',
    inside.claims > 0 && `${inside.claims} facts AI states about you, to check`,
    inside.content_ideas > 0 && `${inside.content_ideas} pages to publish so AI learns about you`,
    'Associations, tone, weak spots and audiences',
    'The full written analysis, and a PDF of everything',
  ].filter(Boolean);
}

/** A button that shows it's working, and puts itself back if the action fails. */
function actionButton(className, content, busyText, action, showError) {
  const label = h('span', null, content);
  const button = h('button', { class: className, type: 'button' }, label);
  button.addEventListener('click', async () => {
    showError(null);
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    label.textContent = busyText;
    try {
      await action();
    } catch (err) {
      showError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      // On success the page navigates away or re-renders; either way this is harmless.
      button.disabled = false;
      button.removeAttribute('aria-busy');
      label.textContent = content;
    }
  });
  return button;
}

/**
 * @param {object} options
 * @param {string} options.brand
 * @param {object} options.inside    the report's premium_summary
 * @param {number} options.credits   bundle credits this browser holds
 * @param {(plan: 'single'|'bundle') => Promise<void>} options.onPay   goes to Stripe
 * @param {() => Promise<void>} options.onUseCredit
 *   Both reject with an Error whose message is safe to show.
 */
export function unlockPanel({ brand, inside, credits = 0, onPay, onUseCredit }) {
  const error = h('p', { class: 'form-error unlock__error', role: 'alert', hidden: true });
  const showError = (message) => {
    error.hidden = !message;
    if (message) error.replaceChildren(icon('alert'), message);
  };

  const primary = credits > 0
    ? actionButton('btn btn-primary btn-lg btn-block', `Use 1 of your ${credits} ${credits === 1 ? 'credit' : 'credits'}`, 'Unlocking…', onUseCredit, showError)
    : actionButton('btn btn-primary btn-lg btn-block', `Unlock for ${priceLabel()}`, 'Opening secure checkout…', () => onPay('single'), showError);

  const bundle = PRICING.bundle && PRICING.bundleSize > 1 && actionButton(
    'unlock__bundle',
    `${PRICING.bundleSize} full reports for ${money(PRICING.bundle)}`,
    'Opening secure checkout…',
    () => onPay('bundle'),
    showError,
  );

  return h('aside', { class: 'unlock card', id: 'unlock', 'aria-labelledby': 'unlock-title' },
    h('div', { class: 'unlock__intro' },
      h('span', { class: 'unlock__icon' }, icon('lock')),
      h('div', null,
        h('h2', { class: 'unlock__title', id: 'unlock-title' }, 'Unlock the full report'),
        h('p', { class: 'unlock__desc' }, `Everything this scan found about ${brand}, and exactly what to do about it.`))),
    h('ul', { class: 'unlock__features', role: 'list' }, features(inside).map((f) => h('li', null, icon('check'), f))),
    h('div', { class: 'unlock__buy' },
      credits > 0
        ? h('p', { class: 'unlock__price' },
          h('span', { class: 'unlock__amount mono' }, String(credits)),
          h('span', null, credits === 1 ? 'credit left' : 'credits left', h('br'), 'from your bundle'))
        : h('p', { class: 'unlock__price' },
          h('span', { class: 'unlock__amount mono' }, priceLabel()),
          h('span', null, 'one-time', h('br'), 'no subscription')),
      primary),
    error,
    bundle && credits === 0 && h('div', { class: 'unlock__more' },
      bundle,
      h('p', { class: 'unlock__bundle-note' },
        `${money(PRICING.bundle / PRICING.bundleSize)} each. This report now, plus ${PRICING.bundleSize - 1} credits for competitors or a re-scan later.`)),
    h('p', { class: 'unlock__note' }, icon('shield'),
      'Secure checkout by Stripe. Your card details never touch BrandMind. The full report is saved in this browser, so you only pay once.'));
}
