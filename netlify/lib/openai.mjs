// Minimal OpenAI Responses API client. Plain fetch, no SDK, so the function
// bundle stays small and every request option is visible in one place.
//
// Failures are classified so callers can retry only what is worth retrying:
// timeouts, network errors, rate limits (429) and server errors (5xx) are
// retryable; bad requests, auth errors and the like are not.

import { env } from './http.mjs';

const ENDPOINT = 'https://api.openai.com/v1/responses';
const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);

export class UpstreamError extends Error {
  constructor(message, { status = 0, timeout = false, retryable = false, retryAfterMs = null } = {}) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.timeout = timeout;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

/** The model answered, but not in a usable shape (bad JSON, schema mismatch, refusal). Worth one more try. */
export class OutputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OutputError';
    this.retryable = true;
  }
}

/**
 * Models are read at call time so a deploy can switch them with an env var.
 * gpt-6-luna is the cheapest model OpenAI lists that supports both the web
 * search tool and strict JSON schemas, so it is the default for every step.
 */
export const models = () => ({
  search: env('MODEL_SEARCH', 'gpt-6-luna'),
  answer: env('MODEL_ANSWER', 'gpt-6-luna'),
  analyze: env('MODEL_ANALYZE', 'gpt-6-luna'),
});

function retryAfter(res) {
  const raw = res.headers.get('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/** POST /v1/responses with a hard timeout. Throws UpstreamError on any failure. */
export async function createResponse(body, { apiKey, timeoutMs }) {
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
    });
  } catch (err) {
    const timeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    throw new UpstreamError(
      timeout ? `OpenAI did not answer within ${timeoutMs} ms` : `Could not reach OpenAI: ${err?.message}`,
      { timeout, retryable: true },
    );
  }
  if (!res.ok) {
    // Log the status only; the body can echo our prompt back.
    throw new UpstreamError(`OpenAI returned HTTP ${res.status}`, {
      status: res.status,
      retryable: RETRYABLE_STATUS.has(res.status),
      retryAfterMs: retryAfter(res),
    });
  }
  try {
    return await res.json();
  } catch {
    throw new UpstreamError('OpenAI returned a response that is not JSON', { status: res.status, retryable: true });
  }
}

// ---- Retries ------------------------------------------------------------------

/** Timing knobs, exported so tests can make retries instant. */
export const retryTiming = { baseMs: 700, maxMs: 4000, minAttemptMs: 4000 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Run `attempt` until it succeeds, retrying retryable errors with exponential
 * backoff and jitter. Never starts a retry that couldn't finish before
 * `deadline` (a Date.now() timestamp), so a stage always ends inside its time
 * budget. `attempt` receives the milliseconds left before the deadline.
 * `minAttemptMs` is the least time worth starting another attempt with.
 */
export async function withRetry(attempt, { retries = 2, deadline = Infinity, onRetry, minAttemptMs = retryTiming.minAttemptMs } = {}) {
  const { baseMs, maxMs } = retryTiming;
  for (let n = 0; ; n += 1) {
    try {
      return await attempt({ attempt: n, remainingMs: deadline - Date.now() });
    } catch (err) {
      if (err?.retryable !== true || n >= retries) throw err;
      const ceiling = Math.min(maxMs, baseMs * 2 ** n);
      // Respect Retry-After when OpenAI sends one; otherwise "equal jitter" backoff.
      const wait = err.retryAfterMs != null ? Math.min(err.retryAfterMs, maxMs) : ceiling / 2 + Math.random() * (ceiling / 2);
      if (Date.now() + wait + minAttemptMs > deadline) throw err;
      onRetry?.({ attempt: n + 1, waitMs: Math.round(wait), error: err });
      await sleep(wait);
    }
  }
}

// ---- Reading responses -----------------------------------------------------------

/** All output_text parts of all message items, joined. */
export function extractText(response) {
  return (response?.output ?? [])
    .filter((item) => item?.type === 'message')
    .flatMap((item) => item.content ?? [])
    .filter((part) => part?.type === 'output_text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim();
}

/** True if the model declined to answer. */
export function isRefusal(response) {
  return (response?.output ?? [])
    .filter((item) => item?.type === 'message')
    .some((item) => (item.content ?? []).some((part) => part?.type === 'refusal'));
}

/** Unique http(s) URLs cited by the web search tool. */
export function extractCitations(response) {
  const urls = (response?.output ?? [])
    .filter((item) => item?.type === 'message')
    .flatMap((item) => item.content ?? [])
    .flatMap((part) => part?.annotations ?? [])
    .filter((a) => a?.type === 'url_citation' && typeof a.url === 'string')
    .map((a) => a.url);
  return [...new Set(urls)].filter((u) => /^https?:\/\//i.test(u));
}

/** Parse a JSON object from model output, tolerating stray code fences. */
export function parseJsonObject(raw) {
  let s = String(raw ?? '').replace(/```json/gi, '').replace(/```/g, '').trim();
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a === -1 || b <= a) throw new SyntaxError('No JSON object in model output');
  s = s.slice(a, b + 1);
  const value = JSON.parse(s);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SyntaxError('Model output is not a JSON object');
  return value;
}
