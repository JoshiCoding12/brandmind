// Which parts of a report are free and which are in the paid full report.
// Shared by the server, which splits a finished report and keeps the paid
// part until Stripe confirms a payment, and the browser, which merges the two
// halves back together after unlocking.
//
// Free: the score and its breakdown, the summary, how AI introduces you, the
// most revealing quote, sentiment, category visibility, whether AI confuses
// you with another brand (not who), the cited websites, and the #1 fix.
// Paid: everything below, plus the name of the brand you're confused with.

import { confusionName } from '../lib/format.js';

export const PREMIUM_FIELDS = Object.freeze([
  'improvement_tips',
  'ai_visibility_steps',
  'content_ideas',
  'competitors',
  'question_insights',
  'claims',
  'brand_associations',
  'tone_profile',
  'weak_spots',
  'audience_visibility',
  'name_recognizability',
  'name_rec_good',
  'full_summary',
  'raw_responses',
]);

/** Shown in place of the confused-with name until the report is unlocked. */
export const HIDDEN_NAME = 'Hidden until unlocked';

const count = (value) => (Array.isArray(value) ? value.filter(Boolean).length : 0);

/** A report is worth selling only if the improvement analysis came back. */
export const hasPremium = (data) => count(data?.improvement_tips) > 0;

/** What the full report holds, so the paywall can list it truthfully. */
export function premiumSummary(data) {
  return {
    fixes: count(data.improvement_tips),
    steps: count(data.ai_visibility_steps),
    content_ideas: count(data.content_ideas),
    competitors: count(data.competitors),
    questions: count(data.question_insights),
    claims: count(data.claims),
    answers: count(data.raw_responses),
    confusion: Boolean(confusionName(data.brand_confusion)),
  };
}

/**
 * Split finished report data into what anyone may see and what is sold.
 * `free.locked` marks the free half; the browser renders the paywall from it.
 */
export function splitReport(data) {
  const free = {};
  const premium = {};
  for (const [key, value] of Object.entries(data)) {
    (PREMIUM_FIELDS.includes(key) ? premium : free)[key] = value;
  }
  const confused = Boolean(confusionName(data.brand_confusion));
  premium.brand_confusion = data.brand_confusion ?? null;
  free.brand_confusion = confused ? HIDDEN_NAME : null;
  free.improvement_tips = (data.improvement_tips ?? []).slice(0, 1); // the free sneak peek
  free.premium_summary = premiumSummary(data);
  free.locked = true;
  return { free, premium };
}

/** Put the paid half back into a saved free report. */
export function mergePremium(free, premium) {
  const merged = { ...free, ...premium };
  delete merged.locked;
  return merged;
}
