// Bundle credits, as this browser remembers them.
//
// A bundle payment unlocks one report and leaves credits for later ones. The
// credits themselves are counted on the server, against the Stripe Checkout
// session that paid for them (netlify/functions/unlock.mjs). This browser only
// keeps that session id and the last count the server reported, to show the
// "Use a credit" button; editing the count here unlocks nothing.

const KEY = 'bm_bundle_pass';

/** { sessionId, remaining } or null. */
export function getPass() {
  try {
    const pass = JSON.parse(localStorage.getItem(KEY) || 'null');
    return pass && typeof pass.sessionId === 'string' ? { sessionId: pass.sessionId, remaining: Math.max(0, Number(pass.remaining) || 0) } : null;
  } catch {
    return null;
  }
}

export const getCredits = () => getPass()?.remaining ?? 0;

/** Remember what the server said about a bundle session. */
export function setPass(sessionId, remaining) {
  try { localStorage.setItem(KEY, JSON.stringify({ sessionId, remaining })); } catch { /* ignore */ }
  document.dispatchEvent(new CustomEvent('credits:change', { detail: getCredits() }));
}
