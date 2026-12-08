// Input rules for a scan, shared by the browser (instant feedback) and the
// Netlify Function (the check that actually counts). Never trust the client:
// the server runs exactly this code again on every request.

export const INPUT_LIMITS = Object.freeze({
  brandMin: 2,
  brandMax: 60,
  industryMax: 60,
});

// Letters and marks in any language, digits, spaces and the punctuation real
// brand names use (AT&T, 7-Eleven, Yahoo!, Ben & Jerry's, Booking.com).
const ALLOWED = /^[\p{L}\p{M}\p{N} &'’.,\-+!?()/:#@*]+$/u;

// Control characters (newlines, tabs…) become spaces.
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
// Soft hyphen, zero-width, direction-override and other invisible formatting
// characters are removed: they can hide text from a person reading logs or prompts.
const INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/** Normalize Unicode, drop invisible characters and collapse whitespace. Non-strings become ''. */
export function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Length in characters as a person counts them (emoji count as one). */
const length = (s) => Array.from(s).length;

function checkField(value, { label, required, min = 0, max }) {
  if (!value) return required ? `Enter a ${label} to scan.` : null;
  if (length(value) < min) return `${label[0].toUpperCase()}${label.slice(1)}s need at least ${min} characters.`;
  if (length(value) > max) return `Keep the ${label} under ${max} characters.`;
  if (/:\/\/|^www\./i.test(value)) return `Enter the ${label} itself, not a web address.`;
  if (!ALLOWED.test(value)) return `Use letters, numbers and basic punctuation in the ${label}.`;
  return null;
}

/**
 * Validate and clean scan input.
 * @returns {{ ok: true, value: { brand: string, industry: string } }
 *         | { ok: false, field: 'brand' | 'industry', message: string }}
 */
export function validateScanInput(input) {
  const brand = cleanText(input?.brand);
  const industry = cleanText(input?.industry);

  const brandError = checkField(brand, { label: 'brand name', required: true, min: INPUT_LIMITS.brandMin, max: INPUT_LIMITS.brandMax });
  if (brandError) return { ok: false, field: 'brand', message: brandError };

  const industryError = checkField(industry, { label: 'industry', required: false, max: INPUT_LIMITS.industryMax });
  if (industryError) return { ok: false, field: 'industry', message: industryError };

  return { ok: true, value: { brand, industry } };
}
