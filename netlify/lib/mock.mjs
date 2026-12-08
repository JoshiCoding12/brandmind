// Mock mode (SCAN_MODE=mock): the full scan flow with no OpenAI calls and no
// cost. It exists for local development, tests and demos of the progress UI.
// Every answer says it is mock data, and the report is flagged `mock: true` so
// the report page labels it as a test scan.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Small stable number from a string, so the same brand gives the same mock score. */
function seed(text) {
  let n = 0;
  for (const ch of text.toLowerCase()) n = (n * 31 + ch.codePointAt(0)) % 9973;
  return n;
}

export async function mockAnswer(question, brand, industry, { delay = true } = {}) {
  if (delay) await sleep(400 + ((seed(brand) + question.index * 137) % 1400));
  const kind = question.kind === 'search' ? 'with live web search' : 'from model knowledge only';
  return {
    text: `Mock answer (no AI was called). In a live scan this question is answered ${kind}. `
      + `"${brand}" appears here as a ${industry} business so the report layout can be checked end to end.`,
    urls: question.kind === 'search' && question.index === 0 ? ['https://example.com/'] : [],
  };
}

/** Raw analysis objects shaped like the model's output, so they go through the same sanitizer. */
export async function mockAnalysis(brand, industry, { delay = true } = {}) {
  if (delay) await sleep(1200);
  const score = 38 + (seed(brand) % 41);
  const note = 'This is mock data from a local test scan. No AI was called.';
  const core = {
    visibility_score: score,
    potential_score: Math.min(95, score + 24),
    is_unknown: false,
    unknown_reason: null,
    top_association: `${industry} (mock)`,
    one_line_summary: `A mock read of how AI might describe ${brand}. ${note}`,
    cold_intro: `${brand} is a ${industry} business. (Mock introduction for testing.)`,
    best_quote: 'Mock answer (no AI was called).',
    score_meaning: `${note} A live scan explains here what the score means for your business day to day.`,
    sentiment: { positive: 52, neutral: 39, negative: 9 },
    sentiment_meaning: `${note} A live scan explains the tone AI uses about you.`,
    category_visibility: 'sometimes',
    category_visibility_detail: 'Mock result: a live scan checks whether AI recommends you in category searches.',
    category_visibility_meaning: 'Mock result for testing the layout.',
    brand_confusion: null,
  };
  const premium = {
    improvement_tips: [
      { title: 'Mock tip one', detail: 'A live scan writes three tips specific to your brand.' },
      { title: 'Mock tip two', detail: 'Each one is based on what the eight answers said.' },
      { title: 'Mock tip three', detail: note },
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
  return { core, premium };
}
