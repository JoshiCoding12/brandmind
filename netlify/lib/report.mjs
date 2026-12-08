// Turns raw model JSON into the report shape the browser renders. The model is
// treated like any other untrusted input: every field is type-checked, clamped
// and length-limited here, so a malformed answer can't break the page.
//
// The score is not read from the model. buildReportData calculates it from the
// signals with the shared rubric in public/js/shared/score.js.

import { CONSISTENCY_LEVELS, KNOWLEDGE_LEVELS, withScore } from '../../public/js/shared/score.js';
import { EFFORT_LEVELS, IMPACT_LEVELS, VERDICTS } from './schemas.mjs';

const text = (value, max = 700) => {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s || /^(null|none|n\/a|undefined)$/i.test(s)) return null;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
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

const level = (value) => String(value ?? '').toLowerCase().trim();

/**
 * Throws TypeError if a field the score depends on is missing or invalid, so
 * the caller can ask the model again instead of scoring a guess.
 */
export function shapeCore(raw) {
  const knowledge = level(raw?.signals?.knowledge);
  const consistency = level(raw?.signals?.consistency);
  const visibility = level(raw?.category_visibility);
  if (!KNOWLEDGE_LEVELS.includes(knowledge)) throw new TypeError('Analysis has no valid knowledge signal');
  if (!CONSISTENCY_LEVELS.includes(consistency)) throw new TypeError('Analysis has no valid consistency signal');
  if (!VISIBILITY.has(visibility)) throw new TypeError('Analysis has no valid category_visibility');
  if (!raw?.sentiment || typeof raw.sentiment !== 'object') throw new TypeError('Analysis has no sentiment');
  return {
    signals: {
      knowledge,
      knowledge_reason: text(raw.signals.knowledge_reason, 300),
      consistency,
      consistency_reason: text(raw.signals.consistency_reason, 300),
    },
    unknown_reason: text(raw?.unknown_reason, 300),
    top_association: text(raw?.top_association, 80),
    one_line_summary: text(raw?.one_line_summary, 300),
    cold_intro: text(raw?.cold_intro, 400),
    best_quote: text(raw?.best_quote, 400),
    score_meaning: text(raw?.score_meaning),
    sentiment: normalizeSentiment(raw?.sentiment),
    sentiment_meaning: text(raw?.sentiment_meaning),
    category_visibility: visibility,
    category_visibility_detail: text(raw?.category_visibility_detail, 400),
    category_visibility_meaning: text(raw?.category_visibility_meaning, 400),
    brand_confusion: text(raw?.brand_confusion, 80),
  };
}

const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);
const oneOf = (value, allowed) => (allowed.includes(level(value)) ? level(value) : null);
const questionNumber = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
};
const squash = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

export function shapePremium(raw) {
  if (!raw || typeof raw !== 'object') return {};
  return {
    improvement_tips: list(raw.improvement_tips, 5)
      .map((t) => ({
        title: text(t?.title, 120),
        detail: text(t?.detail, 400),
        impact: oneOf(t?.impact, IMPACT_LEVELS),
        effort: oneOf(t?.effort, EFFORT_LEVELS),
      }))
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

/**
 * The deep dive. Competitors are kept only if their name really appears in
 * the answers and isn't the brand itself, so a model that invents a rival
 * can't put one in the report.
 */
export function shapeDeep(raw, { brand = '', answers = [] } = {}) {
  if (!raw || typeof raw !== 'object') return {};
  const corpus = squash(answers.filter(Boolean).join(' '));
  const self = squash(brand);
  const seenQuestions = new Set();
  const seenNames = new Set();
  return {
    question_insights: list(raw.question_insights, 12)
      .map((q) => ({ question: questionNumber(q?.question), verdict: oneOf(q?.verdict, VERDICTS), takeaway: text(q?.takeaway, 300) }))
      .filter((q) => q.question && q.verdict && q.takeaway && !seenQuestions.has(q.question) && seenQuestions.add(q.question))
      .sort((a, b) => a.question - b.question),
    competitors: list(raw.competitors, 8)
      .map((c) => ({ name: text(c?.name, 80), why: text(c?.why, 300) }))
      .filter((c) => {
        if (!c.name) return false;
        const key = squash(c.name);
        if (!key || key === self || seenNames.has(key) || !corpus.includes(key)) return false;
        seenNames.add(key);
        return true;
      })
      .slice(0, 5),
    claims: list(raw.claims, 6)
      .map((c) => ({ claim: text(c?.claim, 240), question: questionNumber(c?.question) }))
      .filter((c) => c.claim),
    content_ideas: list(raw.content_ideas, 4)
      .map((c) => ({ title: text(c?.title, 120), why: text(c?.why, 300) }))
      .filter((c) => c.title),
  };
}

/** The finished report: sanitized fields, the answers, cited sites, and the rubric score. */
export function buildReportData({ core, premium, deep = {}, answers, urls, mock = false, now = new Date() }) {
  return withScore({
    ...deep,
    ...premium,
    ...core,
    raw_responses: answers.map((a) => a ?? 'No answer: this question failed during the scan.'),
    associated_websites: urls.slice(0, 8),
    generated_at: now.toISOString(),
    ...(mock ? { mock: true } : {}),
  });
}
