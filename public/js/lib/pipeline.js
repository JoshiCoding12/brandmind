// Scan pipeline, ported from the original single-file version so the UI can be
// rebuilt first. It still calls OpenAI from the browser with a placeholder key,
// which is why live scans are switched off for now.
// TODO(phase 1+2): replace this module's internals with a call to the
// /api/scan Netlify Function (key on the server, streamed progress, retries,
// structured outputs). The event shape below is the contract the UI expects.
//
// Events passed to onEvent:
//   { type: 'step',   step: 'prepare'|'gather'|'analyze'|'report', status: 'active'|'done' }
//   { type: 'answer', index: 0-7, status: 'done'|'failed' }

import { buildQuestions } from './questions.js';
import { normalizeSentiment } from './format.js';

const OPENAI_API_KEY = 'sk-PASTE-YOUR-KEY-HERE'; // never ship a real key in browser code
const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

export const LIVE_SCANS_AVAILABLE = !OPENAI_API_KEY.includes('PASTE');

export class ScanError extends Error {
  constructor(message, { code = 'scan_failed' } = {}) {
    super(message);
    this.name = 'ScanError';
    this.code = code;
  }
}

async function chat(body) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new ScanError(`The AI service returned an error (${res.status}).`);
  const json = await res.json();
  return json.choices[0].message;
}

const urlsFrom = (msg) => {
  const annotated = (msg.annotations || [])
    .filter((a) => a.type === 'url_citation')
    .map((a) => a.url_citation?.url)
    .filter(Boolean);
  const inText = (msg.content.match(/https?:\/\/[^\s)\]",<>]+/g) || []).map((u) => u.replace(/[.,;:!?]+$/, ''));
  return [...new Set([...annotated, ...inText])];
};

async function ask(question) {
  if (question.kind === 'search') {
    const msg = await chat({ model: 'gpt-4o-mini-search-preview', max_tokens: 350, messages: [{ role: 'user', content: question.prompt }] });
    return { text: msg.content.trim(), urls: urlsFrom(msg) };
  }
  const msg = await chat({ model: 'gpt-4o-mini', max_tokens: 300, temperature: 0.4, messages: [{ role: 'user', content: question.prompt }] });
  return { text: msg.content.trim(), urls: [] };
}

function parseJsonObject(raw) {
  let s = String(raw).replace(/```json/gi, '').replace(/```/g, '').trim();
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a !== -1 && b !== -1) s = s.slice(a, b + 1);
  return JSON.parse(s);
}

async function analyze(prompt) {
  const msg = await chat({
    model: 'gpt-4o-mini',
    max_tokens: 900,
    temperature: 0.3,
    messages: [
      { role: 'system', content: 'You are a JSON-only API. Respond with a single valid JSON object and nothing else. No markdown, no explanation, no code fences. Start with { end with }.' },
      { role: 'user', content: prompt },
    ],
  });
  return msg.content.trim();
}

function corePrompt(b, ind, responses) {
  return `You are a brand perception analyst. Analyze these 8 AI responses about "${b}" in "${ind}".
CRITICAL: Return ONLY a raw JSON object. No markdown. No explanation. Start with { end with }.
If you have little info, set visibility_score 10-18 and is_unknown true.
Use SPECIFIC non-round numbers — e.g. 67, 43, 82 — never multiples of 10.
Sentiment MUST sum to exactly 100. Derive sentiment from Q8 adjectives first, then the other responses.
Write all text fields talking directly to the business owner: "your brand", "you", "your business".
IMPORTANT: For score_meaning, frame low scores (under 30) as OPPORTUNITY, not failure. Never say the brand "doesn't exist" or is "invisible" — always forward-looking.

{
  "visibility_score":<0-100>,
  "is_unknown":<true/false>,
  "unknown_reason":"<brief or null>",
  "top_association":"<dominant word/phrase AI associates with brand>",
  "one_line_summary":"<one punchy sentence capturing AI perception>",
  "cold_intro":"<exactly how AI would introduce this brand to someone who's never heard of it — one natural sentence>",
  "best_quote":"<the single most revealing quote or finding from the responses>",
  "score_meaning":"<2 plain-English sentences: what this score means day-to-day for the business>",
  "sentiment":{"positive":<0-100>,"neutral":<0-100>,"negative":<0-100>},
  "sentiment_meaning":"<2 sentences explaining what the sentiment split means for the business>",
  "category_visibility":"<yes/no/sometimes>",
  "category_visibility_detail":"<one sentence — does AI recommend them in category searches?>",
  "category_visibility_meaning":"<1-2 sentences — what this means for inbound from AI>",
  "brand_confusion":"<competitor name brand is confused with, or null>",
  "potential_score":<number 0-100, realistic ceiling with improvements>
}
Responses:
${responses.map((r, i) => `Q${i + 1}: "${r}"`).join('\n\n')}`;
}

function premiumPrompt(b, ind, responses, core) {
  const digest = responses.map((r, i) => `Q${i + 1}: ${r.length > 280 ? `${r.slice(0, 280)}…` : r}`).join('\n');
  return `You are a brand strategist. Based on this AI research digest about "${b}" in "${ind}" and its core perception score of ${core.visibility_score}/100 (top association: "${core.top_association}", confusion: ${core.brand_confusion || 'none'}), produce the premium analysis.
CRITICAL: Return ONLY a raw JSON object. No markdown. No explanation. Start with { end with }.
Write all fields directly to the business owner: "your brand", "you", "your business".

{
  "improvement_tips":[{"title":"<short specific action>","detail":"<one sentence how-to>"},{"title":"...","detail":"..."},{"title":"...","detail":"..."}],
  "ai_visibility_steps":[{"step":"<title>","why":"<one sentence why this specifically helps AI perception>"},{"step":"...","why":"..."},{"step":"...","why":"..."},{"step":"...","why":"..."}],
  "brand_associations":["<w1>","<w2>","<w3>","<w4>","<w5>"],
  "tone_profile":"<single word or short phrase AI would use to describe communication style>",
  "weak_spots":"<2-3 plain sentences about the brand's biggest AI perception risks>",
  "audience_visibility":{"beginner":"<2-3 sentences>","expert":"<2-3 sentences>"},
  "name_recognizability":"<2 sentences — is the brand name distinctive and memorable to AI?>",
  "name_rec_good":<true/false>,
  "full_summary":"<4-5 rich sentences — complete picture of AI perception, honest, specific>"
}
Research digest:
${digest}`;
}

/** Run a full scan. Resolves with the report data object. */
export async function runScan({ brand, industry }, onEvent = () => {}) {
  if (!LIVE_SCANS_AVAILABLE) {
    throw new ScanError('Live scans are paused while the AI pipeline is being upgraded. The sample report shows everything a scan produces.', { code: 'unavailable' });
  }

  onEvent({ type: 'step', step: 'prepare', status: 'active' });
  const questions = buildQuestions(brand, industry);
  onEvent({ type: 'step', step: 'prepare', status: 'done' });

  onEvent({ type: 'step', step: 'gather', status: 'active' });
  const results = await Promise.all(
    questions.map((q) =>
      ask(q).then(
        (r) => { onEvent({ type: 'answer', index: q.index, status: 'done' }); return r; },
        (err) => { onEvent({ type: 'answer', index: q.index, status: 'failed' }); throw err; },
      ),
    ),
  );
  onEvent({ type: 'step', step: 'gather', status: 'done' });

  const responses = results.map((r) => r.text);
  const trimmed = responses.map((r) => (r.length > 600 ? `${r.slice(0, 600)}…` : r));
  const urls = [...new Set(results.flatMap((r) => r.urls))].filter((u) => u.startsWith('http')).slice(0, 8);

  onEvent({ type: 'step', step: 'analyze', status: 'active' });
  let core;
  try {
    core = parseJsonObject(await analyze(corePrompt(brand, industry, trimmed)));
  } catch {
    throw new ScanError('The analysis came back in an unexpected format. Please try again.');
  }
  core.sentiment = normalizeSentiment(core.sentiment);
  let premium = {};
  try {
    premium = parseJsonObject(await analyze(premiumPrompt(brand, industry, trimmed, core)));
  } catch { /* premium sections fall back to empty states */ }
  onEvent({ type: 'step', step: 'analyze', status: 'done' });

  onEvent({ type: 'step', step: 'report', status: 'active' });
  const data = { ...core, ...premium, sentiment: core.sentiment, raw_responses: responses, associated_websites: urls };
  onEvent({ type: 'step', step: 'report', status: 'done' });
  return data;
}
