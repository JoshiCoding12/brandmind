// Retries, backoff and failure classification for OpenAI calls.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createResponse, retryTiming, UpstreamError, withRetry } from '../netlify/lib/openai.mjs';

const realFetch = globalThis.fetch;
const realTiming = { ...retryTiming };
beforeEach(() => Object.assign(retryTiming, { baseMs: 1, maxMs: 5, minAttemptMs: 1 }));
afterEach(() => {
  Object.assign(retryTiming, realTiming);
  globalThis.fetch = realFetch;
});

const flaky = (failures, error = () => new UpstreamError('busy', { status: 503, retryable: true })) => {
  let n = 0;
  const fn = async () => {
    n += 1;
    if (n <= failures) throw error();
    return 'ok';
  };
  fn.calls = () => n;
  return fn;
};

test('retryable failures are retried until one succeeds', async () => {
  const attempt = flaky(2);
  const retries = [];
  assert.equal(await withRetry(attempt, { onRetry: (info) => retries.push(info.attempt) }), 'ok');
  assert.equal(attempt.calls(), 3);
  assert.deepEqual(retries, [1, 2]);
});

test('it gives up after the allowed number of retries', async () => {
  const attempt = flaky(10);
  await assert.rejects(withRetry(attempt, { retries: 2 }), /busy/);
  assert.equal(attempt.calls(), 3);
});

test('errors that a retry cannot fix are thrown at once', async () => {
  const attempt = flaky(1, () => new UpstreamError('bad request', { status: 400, retryable: false }));
  await assert.rejects(withRetry(attempt), /bad request/);
  assert.equal(attempt.calls(), 1);

  const plain = flaky(1, () => new TypeError('a bug'));
  await assert.rejects(withRetry(plain), TypeError);
  assert.equal(plain.calls(), 1);
});

test('no retry is started that could not finish before the deadline', async () => {
  const attempt = flaky(1);
  await assert.rejects(withRetry(attempt, { deadline: Date.now() + 50, minAttemptMs: 1000 }), /busy/);
  assert.equal(attempt.calls(), 1);
});

test('each attempt is told how much time is left', async () => {
  let remaining;
  await withRetry(async ({ remainingMs }) => { remaining = remainingMs; }, { deadline: Date.now() + 5000 });
  assert.ok(remaining > 4000 && remaining <= 5000);
});

test('Retry-After from OpenAI sets the wait, within the cap', async () => {
  const waits = [];
  const attempt = flaky(1, () => new UpstreamError('slow down', { status: 429, retryable: true, retryAfterMs: 2 }));
  await withRetry(attempt, { onRetry: ({ waitMs }) => waits.push(waitMs) });
  assert.deepEqual(waits, [2]);
});

test('HTTP failures are classified as retryable or not', async () => {
  const statusOf = async (status, headers = {}) => {
    globalThis.fetch = async () => new Response('{}', { status, headers });
    return createResponse({}, { apiKey: 'k', timeoutMs: 1000 }).catch((err) => err);
  };
  for (const status of [408, 429, 500, 502, 503, 504]) assert.equal((await statusOf(status)).retryable, true, String(status));
  for (const status of [400, 401, 403, 404]) assert.equal((await statusOf(status)).retryable, false, String(status));
  assert.equal((await statusOf(429, { 'retry-after': '3' })).retryAfterMs, 3000);
});

test('timeouts and network errors are retryable', async () => {
  globalThis.fetch = async () => { throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); };
  const timeout = await createResponse({}, { apiKey: 'k', timeoutMs: 10 }).catch((err) => err);
  assert.equal(timeout.timeout, true);
  assert.equal(timeout.retryable, true);

  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  const network = await createResponse({}, { apiKey: 'k', timeoutMs: 10 }).catch((err) => err);
  assert.equal(network.timeout, false);
  assert.equal(network.retryable, true);
});

test('the API key is never part of an error message', async () => {
  globalThis.fetch = async () => new Response('{"error":{"message":"Incorrect API key provided: sk-secret"}}', { status: 401 });
  const err = await createResponse({}, { apiKey: 'sk-secret', timeoutMs: 1000 }).catch((e) => e);
  assert.ok(!err.message.includes('sk-secret'));
});
