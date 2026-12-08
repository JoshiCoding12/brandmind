// Pure formatting helpers (no DOM). Safe to unit-test in Node.

/**
 * Title-case words that were typed all-lowercase, but leave deliberate
 * casing alone: "nike" -> "Nike", while "eBay" and "iPhone" stay as typed.
 */
export function displayBrand(raw) {
  return String(raw ?? '')
    .trim()
    .split(/\s+/)
    .map((word) => (word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ');
}

export function clampScore(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
}

export const TIERS = [
  { key: 'excellent', label: 'Excellent', min: 80, blurb: 'AI knows you well and recommends you.' },
  { key: 'good',      label: 'Good',      min: 60, blurb: 'AI recognizes you as an established player.' },
  { key: 'fair',      label: 'Fair',      min: 40, blurb: 'AI knows of you, but you are easy to miss.' },
  { key: 'weak',      label: 'Weak',      min: 20, blurb: 'AI has a thin, patchy picture of you.' },
  { key: 'unknown',   label: 'Unknown',   min: 0,  blurb: 'AI has almost nothing to go on yet.' },
];

export function tierFor(score) {
  const s = clampScore(score);
  return TIERS.find((t) => s >= t.min);
}

/** "sometimes" | "yes" | "no" from whatever the model returned. */
export function visibilityStatus(value) {
  const s = String(value ?? '').toLowerCase().trim();
  if (s.startsWith('yes') || s === 'visible') return { key: 'yes', label: 'Visible', tier: 'excellent' };
  if (s.startsWith('no') || s === 'not visible') return { key: 'no', label: 'Not visible', tier: 'weak' };
  return { key: 'sometimes', label: 'Sometimes visible', tier: 'fair' };
}

/** The model sometimes returns "null", "none" or "" instead of null. */
export function confusionName(value) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s || /^(null|none|n\/a|no|false)$/i.test(s)) return null;
  return s;
}

export function normalizeSentiment(sentiment) {
  const p = Math.max(0, Number(sentiment?.positive) || 0);
  const n = Math.max(0, Number(sentiment?.neutral) || 0);
  const g = Math.max(0, Number(sentiment?.negative) || 0);
  const total = p + n + g;
  if (total <= 0) return { positive: 0, neutral: 100, negative: 0 };
  const positive = Math.round((p / total) * 100);
  const negative = Math.round((g / total) * 100);
  return { positive, neutral: 100 - positive - negative, negative };
}

export function hostname(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Dedupe URLs by domain, keep only http(s), cap the list. */
export function uniqueSites(urls, max = 6) {
  const seen = new Set();
  const out = [];
  for (const url of urls ?? []) {
    const domain = hostname(url);
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    out.push({ url, domain });
    if (out.length >= max) break;
  }
  return out;
}

export function timeAgo(ts, now = Date.now()) {
  const sec = Math.max(0, Math.floor((now - ts) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return day === 1 ? 'yesterday' : `${day} days ago`;
  return formatDate(ts);
}

export function formatDate(ts) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(ts));
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}
