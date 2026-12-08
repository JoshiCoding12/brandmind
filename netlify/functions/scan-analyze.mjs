// Stage 2 of a scan: POST /api/scan/analyze  { token }
//
// Verifies the signed token from stage 1, then runs three analyses of the
// eight answers in parallel (none needs another's output):
//   core         the signals behind the score, sentiment, summary (required)
//   improvement  five prioritized fixes, steps, associations, audiences
//   deep         a verdict per question, the competitors AI names, the claims
//                it makes, and content to publish
// All three use strict JSON schemas; a reply that still can't be used (cut off,
// unparseable, failing validation) is asked for again, within the stage's time
// budget. The score is then calculated from the signals with the shared rubric.
//
// Responds { data: <report> }. With payments on, that is the free half and a
// report id, and the paid half waits on the server (lib/reports.mjs).

import {
  assertScanRequest, env, fail, fromHttpError, HttpError, json, readJson,
} from '../lib/http.mjs';
import {
  createResponse, extractText, isRefusal, models, OutputError, parseJsonObject, UpstreamError, withRetry,
} from '../lib/openai.mjs';
import { ANALYSIS_INSTRUCTIONS, corePrompt, deepPrompt, premiumPrompt } from '../lib/prompts.mjs';
import { CORE_SCHEMA, DEEP_SCHEMA, jsonSchemaFormat, PREMIUM_SCHEMA } from '../lib/schemas.mjs';
import { claimToken } from '../lib/limits.mjs';
import { writeCachedReport } from '../lib/cache.mjs';
import { signingSecret, verifyToken } from '../lib/token.mjs';
import { mockAnalysis } from '../lib/mock.mjs';
import { buildReportData, shapeCore, shapeDeep, shapePremium } from '../lib/report.mjs';
import { publishReport } from '../lib/reports.mjs';

const STAGE_BUDGET_MS = 26_000;   // both analyses, retries included
const ATTEMPT_TIMEOUT_MS = 22_000;
const MIN_ATTEMPT_MS = 8_000;     // don't start a retry with less time than an analysis needs

/**
 * One structured analysis call. Returns the shaped object, or throws once the
 * retries or the time budget run out.
 */
function analyze({ name, schema, prompt, shape, apiKey, deadline }) {
  return withRetry(async ({ remainingMs }) => {
    const response = await createResponse({
      model: models().analyze,
      instructions: ANALYSIS_INSTRUCTIONS,
      input: prompt,
      text: jsonSchemaFormat(name, schema),
      reasoning: { effort: 'low' },
      max_output_tokens: 3000,
      store: false,
    }, { apiKey, timeoutMs: Math.min(ATTEMPT_TIMEOUT_MS, remainingMs) });

    // Asking again won't change a refusal, so it isn't retried.
    if (isRefusal(response)) throw new UpstreamError(`The model declined the ${name} analysis`);
    if (response?.status === 'incomplete') {
      throw new OutputError(`The ${name} analysis was cut off (${response.incomplete_details?.reason ?? 'unknown reason'})`);
    }
    try {
      return shape(parseJsonObject(extractText(response)));
    } catch (err) {
      throw new OutputError(`Unusable ${name} analysis: ${err.message}`);
    }
  }, {
    retries: 1,
    deadline,
    minAttemptMs: MIN_ATTEMPT_MS,
    onRetry: ({ error }) => console.warn(`scan-analyze: retrying ${name} analysis: ${error?.message}`),
  });
}

export default async (req) => {
  try {
    assertScanRequest(req);
    const apiKey = env('OPENAI_API_KEY');
    const secret = signingSecret();
    if (!secret) return fail(503, 'not_configured', 'Live scans are switched off on this deployment.');

    const body = await readJson(req, 64 * 1024);
    const scan = verifyToken(body.token, secret);
    if (!scan || scan.v !== 1 || !Array.isArray(scan.answers)) {
      return fail(400, 'invalid_token', 'This scan has expired or is incomplete. Please start it again.');
    }
    if (!scan.mock && !apiKey) return fail(503, 'not_configured', 'Live scans are switched off on this deployment.');
    await claimToken(scan.jti);

    const industry = scan.industry || 'general business';
    const shapeDeepHere = (raw) => shapeDeep(raw, { brand: scan.brand, answers: scan.answers });
    let core;
    let premium;
    let deep;
    if (scan.mock) {
      const raw = await mockAnalysis(scan.brand, industry);
      core = shapeCore(raw.core);
      premium = shapePremium(raw.premium);
      deep = shapeDeepHere(raw.deep);
    } else {
      const deadline = Date.now() + STAGE_BUDGET_MS;
      const run = (name, schema, prompt, shape) => analyze({ name, schema, prompt, shape, apiKey, deadline });
      const [coreResult, premiumResult, deepResult] = await Promise.allSettled([
        run('core', CORE_SCHEMA, corePrompt(scan.brand, industry, scan.answers), shapeCore),
        run('improvement', PREMIUM_SCHEMA, premiumPrompt(scan.brand, industry, scan.answers), shapePremium),
        run('deep', DEEP_SCHEMA, deepPrompt(scan.brand, industry, scan.answers), shapeDeepHere),
      ]);
      if (coreResult.status === 'rejected') {
        console.warn('scan-analyze: core analysis failed:', coreResult.reason?.message);
        return fail(502, 'analysis_failed', "The analysis step didn't complete, even after a retry. Please try again.");
      }
      // The report still works without the other two, so those failures are only logged.
      for (const [name, result] of [['improvement', premiumResult], ['deep', deepResult]]) {
        if (result.status === 'rejected') console.warn(`scan-analyze: ${name} analysis failed:`, result.reason?.message);
      }
      core = coreResult.value;
      premium = premiumResult.status === 'fulfilled' ? premiumResult.value : null;
      deep = deepResult.status === 'fulfilled' ? deepResult.value : null;
    }

    const data = buildReportData({
      core,
      premium: premium ?? {},
      deep: deep ?? {},
      answers: scan.answers,
      urls: scan.urls ?? [],
      mock: scan.mock,
    });
    // Share only complete reports, so a partial one is never served to the next visitor.
    if (premium && deep) await writeCachedReport(scan.brand, scan.industry, data);
    return json(200, { data: await publishReport(data, { brand: scan.brand, industry: scan.industry }) });
  } catch (err) {
    if (err instanceof HttpError) return fromHttpError(err);
    console.error('scan-analyze: unexpected error', err);
    return fail(500, 'server_error', 'Something went wrong on our side. Please try again.');
  }
};

export const config = {
  path: '/api/scan/analyze',
  rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
