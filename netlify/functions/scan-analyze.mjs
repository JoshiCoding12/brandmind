// Stage 2 of a scan: POST /api/scan/analyze  { token }
//
// Verifies the signed token from stage 1, then runs the core analysis and the
// improvement analysis in parallel (neither needs the other's output). The model
// output is sanitized into the report shape before it reaches the browser.
// Responds { data: <report> }.

import {
  assertScanRequest, env, fail, fromHttpError, HttpError, json, readJson,
} from '../lib/http.mjs';
import { createResponse, extractText, models, parseJsonObject } from '../lib/openai.mjs';
import { ANALYSIS_INSTRUCTIONS, corePrompt, premiumPrompt } from '../lib/prompts.mjs';
import { claimToken } from '../lib/limits.mjs';
import { signingSecret, verifyToken } from '../lib/token.mjs';
import { mockAnalysis } from '../lib/mock.mjs';
import { buildReportData, shapeCore, shapePremium } from '../lib/report.mjs';

const ANALYSIS_TIMEOUT_MS = 24_000;

async function analyzeJson(prompt, apiKey) {
  const response = await createResponse({
    model: models().analyze,
    instructions: ANALYSIS_INSTRUCTIONS,
    input: prompt,
    text: { format: { type: 'json_object' } },
    reasoning: { effort: 'low' },
    max_output_tokens: 3000,
    store: false,
  }, { apiKey, timeoutMs: ANALYSIS_TIMEOUT_MS });
  return parseJsonObject(extractText(response));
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
    let rawCore;
    let rawPremium;
    if (scan.mock) {
      ({ core: rawCore, premium: rawPremium } = await mockAnalysis(scan.brand, industry));
    } else {
      const [core, premium] = await Promise.allSettled([
        analyzeJson(corePrompt(scan.brand, industry, scan.answers), apiKey),
        analyzeJson(premiumPrompt(scan.brand, industry, scan.answers), apiKey),
      ]);
      if (core.status === 'rejected') {
        console.warn('scan-analyze: core analysis failed:', core.reason?.message);
        return fail(502, 'analysis_failed', "The analysis step didn't complete. Please try again.");
      }
      if (premium.status === 'rejected') console.warn('scan-analyze: improvement analysis failed:', premium.reason?.message);
      rawCore = core.value;
      rawPremium = premium.status === 'fulfilled' ? premium.value : null;
    }

    let core;
    try {
      core = shapeCore(rawCore);
    } catch (err) {
      console.warn('scan-analyze: unusable core analysis:', err.message);
      return fail(502, 'analysis_failed', "The analysis came back incomplete. Please try again.");
    }
    const data = buildReportData({
      core,
      premium: shapePremium(rawPremium),
      answers: scan.answers,
      urls: scan.urls ?? [],
      mock: scan.mock,
    });
    return json(200, { data });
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
