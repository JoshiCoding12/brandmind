// The AI visibility score, calculated from named signals with fixed weights.
//
// The model never picks the number. The analysis reads the eight answers and
// fills in labelled fields that the JSON schema limits to fixed options: how
// well AI knows you and how consistently it describes you (each with a reason),
// whether it recommends you, the sentiment split, and any brand it confuses you
// with. Only the number of cited websites is counted directly, from the search
// results. This file turns those into points, so every score can be explained
// line by line and the same signals always give the same score. Shared by the server (which stores the
// score) and the browser (which shows the breakdown).

import { confusionName, hostname, normalizeSentiment, visibilityStatus } from '../lib/format.js';

export const KNOWLEDGE_LEVELS = Object.freeze(['none', 'thin', 'basic', 'detailed']);
export const CONSISTENCY_LEVELS = Object.freeze(['low', 'medium', 'high']);

/** Points for each signal. The maxima add up to 100. */
export const RUBRIC = Object.freeze({
  knowledge: { label: 'AI knows who you are', max: 25, points: { none: 0, thin: 8, basic: 16, detailed: 25 } },
  recommendation: { label: 'AI recommends you', max: 25, points: { no: 0, sometimes: 12, yes: 25 } },
  sentiment: { label: 'Positive tone', max: 20 }, // 20 × share of positive statements
  sources: { label: 'Websites AI can cite', max: 10, byCount: [0, 3, 5, 8, 10] }, // 0, 1, 2, 3, 4+ sites
  clarity: { label: 'Clear, consistent identity', max: 20, points: { low: 4, medium: 12, high: 20 }, confusionPenalty: 6 },
});

/** Realistic potential: closing half the gap on every signal. */
export const POTENTIAL_SHARE = 0.5;

const KNOWLEDGE_TEXT = {
  none: 'AI has no information about you',
  thin: 'AI knows you exist but little else',
  basic: 'AI knows the basics about you',
  detailed: 'AI knows you in detail',
};
const CONSISTENCY_TEXT = {
  low: 'AI gives a patchy or contradictory picture of you',
  medium: 'AI describes you mostly consistently',
  high: 'AI describes you the same way every time',
};

function countSites(urls) {
  return new Set((urls ?? []).map(hostname).filter(Boolean)).size;
}

/**
 * Score a report's data. Returns null for reports saved before signals existed
 * (they keep the score they were saved with).
 * @returns {{ score: number, potential: number, isUnknown: boolean, parts: Array<{ key, label, points, max, summary, reason }> } | null}
 */
export function scoreReport(data) {
  const signals = data?.signals;
  if (!signals || !KNOWLEDGE_LEVELS.includes(signals.knowledge) || !CONSISTENCY_LEVELS.includes(signals.consistency)) {
    return null;
  }

  const vis = visibilityStatus(data.category_visibility);
  const sentiment = normalizeSentiment(data.sentiment);
  const sites = countSites(data.associated_websites);
  const confusedWith = confusionName(data.brand_confusion);
  const R = RUBRIC;

  const clarityBase = R.clarity.points[signals.consistency];
  const parts = [
    {
      key: 'knowledge',
      points: R.knowledge.points[signals.knowledge],
      summary: KNOWLEDGE_TEXT[signals.knowledge],
      reason: signals.knowledge_reason || null,
    },
    {
      key: 'recommendation',
      points: R.recommendation.points[vis.key],
      summary: { yes: 'Named when people ask for businesses like yours', sometimes: 'Named for some category questions, not others', no: 'Not named when people ask for businesses like yours' }[vis.key],
      reason: data.category_visibility_detail || null,
    },
    {
      key: 'sentiment',
      points: Math.round((R.sentiment.max * sentiment.positive) / 100),
      summary: `${sentiment.positive}% of what AI says about you is positive`,
      reason: null,
    },
    {
      key: 'sources',
      points: R.sources.byCount[Math.min(sites, R.sources.byCount.length - 1)],
      summary: sites === 0 ? 'No websites were cited for you' : `${sites} ${sites === 1 ? 'website was' : 'different websites were'} cited for you`,
      reason: null,
    },
    {
      key: 'clarity',
      points: Math.max(0, clarityBase - (confusedWith ? R.clarity.confusionPenalty : 0)),
      summary: confusedWith
        ? `${CONSISTENCY_TEXT[signals.consistency]}, but sometimes confuses you with another brand (−${R.clarity.confusionPenalty})`
        : CONSISTENCY_TEXT[signals.consistency],
      reason: signals.consistency_reason || null,
    },
  ].map((p) => ({ ...p, label: R[p.key].label, max: R[p.key].max }));

  const score = parts.reduce((sum, p) => sum + p.points, 0);
  const gap = parts.reduce((sum, p) => sum + (p.max - p.points), 0);
  return {
    score,
    potential: Math.min(100, score + Math.round(gap * POTENTIAL_SHARE)),
    isUnknown: signals.knowledge === 'none' || signals.knowledge === 'thin',
    parts,
  };
}

/** Report data with its score fields filled in from the rubric. */
export function withScore(data) {
  const result = scoreReport(data);
  if (!result) return data;
  return { ...data, visibility_score: result.score, potential_score: result.potential, is_unknown: result.isUnknown };
}
