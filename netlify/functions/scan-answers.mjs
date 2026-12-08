// Stage 1 of a scan: POST /api/scan/answers  { brand, industry }
//
// Asks the eight research questions in parallel and streams progress back as
// newline-delimited JSON, one event per line:
//   {"type":"start","total":8}
//   {"type":"answer","index":3,"status":"retrying"}     a failed attempt is being retried
//   {"type":"answer","index":3,"status":"done"}         (or "failed")
//   {"type":"answers","token":"…","answered":8}         last line on success
//   {"type":"error","code":"too_few_answers","message":"…"}   last line on failure
// The token is signed and goes to /api/scan/analyze (stage 2).
//
// If the same brand and industry were scanned in the last SCAN_CACHE_HOURS, the
// stored report is sent straight back instead, and no free scan is used:
//   {"type":"start","total":8}
//   {"type":"report","data":{…},"cached":true}

import {
  assertScanRequest, clientIp, env, fail, fromHttpError, HttpError, ndjsonResponse, readJson,
} from '../lib/http.mjs';
import { createResponse, extractCitations, extractText, models, UpstreamError, withRetry } from '../lib/openai.mjs';
import { ANSWER_INSTRUCTIONS } from '../lib/prompts.mjs';
import { reserveScan } from '../lib/limits.mjs';
import { readCachedReport } from '../lib/cache.mjs';
import { publishReport } from '../lib/reports.mjs';
import { signingSecret, signToken } from '../lib/token.mjs';
import { mockAnswer } from '../lib/mock.mjs';
import { validateScanInput } from '../../public/js/shared/validate.js';
import { buildQuestions, QUESTIONS } from '../../public/js/shared/questions.js';

const MIN_ANSWERS = 6;          // fewer than this and the analysis would be guesswork
const STAGE_BUDGET_MS = 26_000; // the whole stage, retries included, stays inside Netlify's time limit
const ATTEMPT_TIMEOUT_MS = { search: 20_000, model: 12_000 }; // one attempt at one question
const MAX_ANSWER_CHARS = 1500;

const clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

async function ask(question, apiKey, timeoutMs) {
  const m = models();
  const search = question.kind === 'search';
  const response = await createResponse({
    model: search ? m.search : m.answer,
    instructions: ANSWER_INSTRUCTIONS,
    input: question.prompt,
    ...(search ? { tools: [{ type: 'web_search', search_context_size: 'low' }] } : {}),
    reasoning: { effort: search ? 'low' : 'none' },
    max_output_tokens: search ? 1200 : 500,
    store: false,
  }, { apiKey, timeoutMs });
  const text = extractText(response);
  if (!text) throw new UpstreamError('The model returned an empty answer', { retryable: true });
  return { text: clip(text, MAX_ANSWER_CHARS), urls: search ? extractCitations(response) : [] };
}

/** Send a whole NDJSON body made of fixed events. */
function eventStream(events) {
  const encoder = new TextEncoder();
  return ndjsonResponse(new ReadableStream({
    start(controller) {
      for (const event of events) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      controller.close();
    },
  }));
}

export default async (req, context) => {
  let input;
  let mock;
  let apiKey;
  let secret;
  try {
    assertScanRequest(req);
    mock = env('SCAN_MODE') === 'mock';
    apiKey = env('OPENAI_API_KEY');
    secret = signingSecret();
    if ((!mock && !apiKey) || !secret) {
      return fail(503, 'not_configured', 'Live scans are switched off on this deployment. The example report shows everything a scan produces.');
    }
    const result = validateScanInput(await readJson(req, 1024));
    if (!result.ok) return fail(400, 'invalid_input', result.message, { field: result.field });
    input = result.value;

    // A recent report for the same brand costs nothing and uses no free scan.
    // With payments on, the visitor gets the free half and a fresh report id of their own.
    const cached = mock ? null : await readCachedReport(input.brand, input.industry);
    if (cached) {
      const data = await publishReport(cached, input);
      return eventStream([{ type: 'start', total: QUESTIONS.length }, { type: 'report', data, cached: true }]);
    }

    await reserveScan(clientIp(req, context));
  } catch (err) {
    if (err instanceof HttpError) return fromHttpError(err);
    console.error('scan-answers: unexpected error', err);
    return fail(500, 'server_error', 'Something went wrong on our side. Please try again.');
  }

  const { brand, industry } = input;
  const questions = buildQuestions(brand, industry);
  const flaky = mock && env('SCAN_MOCK_FLAKY') === '1';
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      const deadline = Date.now() + STAGE_BUDGET_MS;
      send({ type: 'start', total: questions.length });

      const results = await Promise.all(questions.map(async (q) => {
        try {
          const answer = await withRetry(
            ({ attempt, remainingMs }) => (mock
              ? mockAnswer(q, brand, industry || 'general business', { attempt, flaky })
              : ask(q, apiKey, Math.min(ATTEMPT_TIMEOUT_MS[q.kind] ?? ATTEMPT_TIMEOUT_MS.model, remainingMs))),
            {
              deadline,
              onRetry: ({ attempt, error }) => {
                console.warn(`scan-answers: question ${q.index + 1} attempt ${attempt} failed (${error?.message}), retrying`);
                send({ type: 'answer', index: q.index, status: 'retrying' });
              },
            },
          );
          send({ type: 'answer', index: q.index, status: 'done' });
          return answer;
        } catch (err) {
          console.warn(`scan-answers: question ${q.index + 1} failed: ${err?.message}`);
          send({ type: 'answer', index: q.index, status: 'failed' });
          return null;
        }
      }));

      const answered = results.filter(Boolean).length;
      if (answered < MIN_ANSWERS) {
        send({
          type: 'error',
          code: 'too_few_answers',
          message: `Only ${answered} of ${questions.length} questions came back, even after retrying, which isn't enough for a fair report. The AI service may be busy, so please try again in a minute.`,
        });
      } else {
        const token = signToken({
          v: 1,
          brand,
          industry,
          mock,
          answers: results.map((r) => r?.text ?? null),
          urls: [...new Set(results.flatMap((r) => r?.urls ?? []))].slice(0, 8),
        }, secret);
        send({ type: 'answers', token, answered });
      }
      controller.close();
    },
  });

  return ndjsonResponse(stream);
};

export const config = {
  path: '/api/scan/answers',
  // Burst protection at Netlify's edge, before the function even runs.
  rateLimit: { windowLimit: 3, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
