// Credit system (only active when FLAGS.payments is true).
// A 3-report bundle grants 3 credits; each unlock can spend one instead of a
// new payment. Stripe Payment Links return to the site with ?unlocked=1 or
// ?credits=N. These values live in localStorage, so they are trivially
// editable. That is fine for a demo, but not for real payments (see config.js).

const KEY = 'bm_credits';

export function getCredits() {
  return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0);
}

export function setCredits(n) {
  localStorage.setItem(KEY, String(Math.max(0, n)));
  document.dispatchEvent(new CustomEvent('credits:change', { detail: getCredits() }));
}

export const addCredits = (n) => setCredits(getCredits() + n);

export function consumeCredit() {
  const c = getCredits();
  if (c <= 0) return false;
  setCredits(c - 1);
  return true;
}

/** Read Stripe return params once, then clean the URL so a refresh can't replay them. */
export function handlePaymentReturn() {
  const params = new URLSearchParams(location.search);
  const unlocked = params.get('unlocked') === '1';
  const credits = parseInt(params.get('credits') || '0', 10) || 0;
  if (credits > 0) addCredits(credits);
  if (unlocked || credits > 0) {
    sessionStorage.setItem('bm_pending_unlock', '1');
    params.delete('unlocked');
    params.delete('credits');
    const query = params.toString();
    history.replaceState({}, '', location.pathname + (query ? `?${query}` : '') + location.hash);
  }
}

export function takePendingUnlock() {
  const pending = sessionStorage.getItem('bm_pending_unlock') === '1';
  sessionStorage.removeItem('bm_pending_unlock');
  return pending;
}
