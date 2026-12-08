// Mock mode (SCAN_MODE=mock): the full scan flow with no OpenAI calls and no
// cost. It exists for local development, tests and demos of the progress UI.
// Every answer says it is mock data, and the report is flagged `mock: true` so
// the report page labels it as a test scan.
//
// With SCAN_MOCK_FLAKY=1 (dev server: --flaky) the first attempt at two of the
// questions fails like a timeout would, so the retry path can be watched too.

import { UpstreamError } from './openai.mjs';

const FLAKY_QUESTIONS = new Set([2, 5]);
const MOCK_RIVALS = ['Northwind Mock Co', 'Contoso Mock Studio'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Small stable number from a string, so the same brand gives the same mock score. */
function seed(text) {
  let n = 0;
  for (const ch of text.toLowerCase()) n = (n * 31 + ch.codePointAt(0)) % 9973;
  return n;
}

export async function mockAnswer(question, brand, industry, { delay = true, attempt = 0, flaky = false } = {}) {
  if (delay) await sleep(400 + ((seed(brand) + question.index * 137) % 1400));
  if (flaky && attempt === 0 && FLAKY_QUESTIONS.has(question.index)) {
    throw new UpstreamError('Simulated timeout (mock mode)', { timeout: true, retryable: true });
  }
  const kind = question.kind === 'search' ? 'with live web search' : 'from model knowledge only';
  // The recommendation question names two made-up rivals, so the competitors section has something to show.
  const rivals = question.index === 2 ? ` Other names that come up are ${MOCK_RIVALS.join(' and ')}.` : '';
  return {
    text: `Mock answer (no AI was called). In a live scan this question is answered ${kind}. `
      + `"${brand}" appears here as a ${industry} business so the report layout can be checked end to end.${rivals}`,
    urls: question.kind === 'search' && question.index === 0 ? ['https://example.com/'] : [],
  };
}

/** Raw analysis objects shaped like the model's output, so they go through the same sanitizer. */
export async function mockAnalysis(brand, industry, { delay = true } = {}) {
  if (delay) await sleep(1200);
  const n = seed(brand);
  const note = 'This is mock data from a local test scan. No AI was called.';
  // Signals, not a score: the score is calculated from these with the real rubric.
  const core = {
    signals: {
      knowledge: ['basic', 'detailed', 'thin'][n % 3],
      knowledge_reason: 'Mock rating: a live scan explains how much the eight answers know about you.',
      consistency: ['medium', 'high', 'low'][Math.floor(n / 3) % 3],
      consistency_reason: 'Mock rating: a live scan explains whether the answers agree with each other.',
    },
    unknown_reason: null,
    top_association: `${industry} (mock)`,
    one_line_summary: `A mock read of how AI might describe ${brand}. ${note}`,
    cold_intro: `${brand} is a ${industry} business. (Mock introduction for testing.)`,
    best_quote: 'Mock answer (no AI was called).',
    score_meaning: `${note} A live scan explains here what this level of visibility means for your business day to day.`,
    sentiment: { positive: 52, neutral: 39, negative: 9 },
    sentiment_meaning: `${note} A live scan explains the tone AI uses about you.`,
    category_visibility: 'sometimes',
    category_visibility_detail: 'Mock result: a live scan checks whether AI recommends you in category searches.',
    category_visibility_meaning: 'Mock result for testing the layout.',
    brand_confusion: null,
  };
  const premium = {
    improvement_tips: [
      { title: 'Mock fix one', detail: 'A live scan writes five fixes specific to your brand.', impact: 'high', effort: 'quick' },
      { title: 'Mock fix two', detail: 'Each one is based on what the eight answers said.', impact: 'high', effort: 'moderate' },
      { title: 'Mock fix three', detail: note, impact: 'medium', effort: 'quick' },
      { title: 'Mock fix four', detail: 'Fixes are ordered by expected impact.', impact: 'medium', effort: 'big' },
      { title: 'Mock fix five', detail: 'This text only checks the layout.', impact: 'low', effort: 'quick' },
    ],
    ai_visibility_steps: [
      { step: 'Mock step one', why: 'A live scan lists the steps most likely to change what AI says.' },
      { step: 'Mock step two', why: note },
      { step: 'Mock step three', why: 'Steps are ordered by expected impact.' },
      { step: 'Mock step four', why: 'This text only checks the layout.' },
    ],
    brand_associations: ['mock', 'test', industry, 'layout', 'sample'],
    tone_profile: 'Mock tone',
    weak_spots: note,
    audience_visibility: { beginner: note, expert: note },
    name_recognizability: note,
    name_rec_good: true,
    full_summary: `${note} Run the site with an OpenAI key to see a real analysis of ${brand}.`,
  };
  const deep = {
    question_insights: Array.from({ length: 8 }, (_, i) => ({
      question: i + 1,
      verdict: ['strong', 'partial', 'missing'][(n + i) % 3],
      takeaway: `Mock takeaway for question ${i + 1}. ${note}`,
    })),
    competitors: MOCK_RIVALS.map((name) => ({ name, why: `Mock: named in the recommendation answer. ${note}` })),
    claims: [
      { claim: `${brand} is a ${industry} business.`, question: 1 },
      { claim: 'Mock claim: a live scan lists the facts AI states about you, to check.', question: 5 },
    ],
    content_ideas: [
      { title: 'Mock page one', why: 'A live scan suggests pages that fill the gaps in what AI knows.' },
      { title: 'Mock page two', why: note },
      { title: 'Mock page three', why: 'Each idea points at a specific gap in the answers.' },
    ],
  };
  return { core, premium, deep };
}
