// Turns raw model JSON into the report shape the browser renders. The model is
// treated like any other untrusted input: every field is type-checked, clamped
// and length-limited here, so a malformed answer can't break the page.

const text = (value, max = 700) => {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s || /^(null|none|n\/a|undefined)$/i.test(s)) return null;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const int = (value, min, max, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const bool = (value) => value === true || value === 'true';

/** Whole-number percentages that always add up to exactly 100. */
export function normalizeSentiment(raw) {
  const parts = ['positive', 'neutral', 'negative'].map((k) => Math.max(0, Number(raw?.[k]) || 0));
  const total = parts.reduce((a, b) => a + b, 0);
  if (total === 0) return { positive: 0, neutral: 100, negative: 0 };
  const exact = parts.map((p) => (p / total) * 100);
  const floored = exact.map(Math.floor);
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);
  // Largest remainder method: hand leftover points to the biggest fractions.
  exact
    .map((v, i) => ({ i, frac: v - floored[i] }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => { if (remainder > 0) { floored[i] += 1; remainder -= 1; } });
  return { positive: floored[0], neutral: floored[1], negative: floored[2] };
}

const VISIBILITY = new Set(['yes', 'no', 'sometimes']);

export function shapeCore(raw) {
  const score = int(raw?.visibility_score, 0, 100, null);
  if (score == null) throw new TypeError('Analysis has no visibility_score');
  const visibility = String(raw?.category_visibility ?? '').toLowerCase().trim();
  return {
    visibility_score: score,
    potential_score: Math.max(score, int(raw?.potential_score, 0, 100, score)),
    is_unknown: bool(raw?.is_unknown),
    unknown_reason: text(raw?.unknown_reason, 300),
    top_association: text(raw?.top_association, 80),
    one_line_summary: text(raw?.one_line_summary, 300),
    cold_intro: text(raw?.cold_intro, 400),
    best_quote: text(raw?.best_quote, 400),
    score_meaning: text(raw?.score_meaning),
    sentiment: normalizeSentiment(raw?.sentiment),
    sentiment_meaning: text(raw?.sentiment_meaning),
    category_visibility: VISIBILITY.has(visibility) ? visibility : 'sometimes',
    category_visibility_detail: text(raw?.category_visibility_detail, 400),
    category_visibility_meaning: text(raw?.category_visibility_meaning, 400),
    brand_confusion: text(raw?.brand_confusion, 80),
  };
}

const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

export function shapePremium(raw) {
  if (!raw || typeof raw !== 'object') return {};
  return {
    improvement_tips: list(raw.improvement_tips, 3)
      .map((t) => ({ title: text(t?.title, 120), detail: text(t?.detail, 400) }))
      .filter((t) => t.title),
    ai_visibility_steps: list(raw.ai_visibility_steps, 6)
      .map((s) => ({ step: text(s?.step, 120), why: text(s?.why, 400) }))
      .filter((s) => s.step),
    brand_associations: list(raw.brand_associations, 8).map((a) => text(a, 40)).filter(Boolean),
    tone_profile: text(raw.tone_profile, 80),
    weak_spots: text(raw.weak_spots),
    audience_visibility: {
      beginner: text(raw.audience_visibility?.beginner),
      expert: text(raw.audience_visibility?.expert),
    },
    name_recognizability: text(raw.name_recognizability),
    name_rec_good: bool(raw.name_rec_good),
    full_summary: text(raw.full_summary, 1400),
  };
}

export function buildReportData({ core, premium, answers, urls, mock = false }) {
  return {
    ...premium,
    ...core,
    raw_responses: answers.map((a) => a ?? 'No answer: this question failed during the scan.'),
    associated_websites: urls.slice(0, 8),
    ...(mock ? { mock: true } : {}),
  };
}
