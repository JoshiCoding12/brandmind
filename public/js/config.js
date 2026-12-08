// Feature flags and product constants. Flip `payments` to true to bring back
// the paywall, credits and pricing UI (the code is kept in /js/features).
// Note: the paywall is client-side only. Before taking real money, premium
// content must be generated or released by the server after payment.

export const FLAGS = Object.freeze({
  payments: false,
});

export const PRICING = Object.freeze({
  single: 4,
  bundle: 10,
  bundleCredits: 3,
});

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
