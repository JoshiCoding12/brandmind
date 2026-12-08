// Minimal OpenAI Responses API client. Plain fetch, no SDK, so the function
// bundle stays small and every request option is visible in one place.

import { env } from './http.mjs';

const ENDPOINT = 'https://api.openai.com/v1/responses';

export class UpstreamError extends Error {
  constructor(message, { status = 0, timeout = false } = {}) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.timeout = timeout;
  }
}

/** Models are read at call time so a deploy can switch them with an env var. */
export const models = () => ({
  search: env('MODEL_SEARCH', 'gpt-6-luna'),
  answer: env('MODEL_ANSWER', 'gpt-6-luna'),
  analyze: env('MODEL_ANALYZE', 'gpt-6-luna'),
});

/** POST /v1/responses with a hard timeout. Throws UpstreamError on any failure. */
export async function createResponse(body, { apiKey, timeoutMs }) {
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    throw new UpstreamError(timeout ? `OpenAI did not answer within ${timeoutMs} ms` : `Could not reach OpenAI: ${err?.message}`, { timeout });
  }
  if (!res.ok) {
    // Log the status only; the body can echo our prompt back.
    throw new UpstreamError(`OpenAI returned HTTP ${res.status}`, { status: res.status });
  }
  return res.json();
}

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
