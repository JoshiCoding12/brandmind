// End-to-end tests of both scan functions, with OpenAI replaced by a fake
// fetch so they run offline, for free, in about a second.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import answersHandler from '../netlify/functions/scan-answers.mjs';
import analyzeHandler from '../netlify/functions/scan-analyze.mjs';
import { resetMemoryStore, MAX_TOKEN_USES } from '../netlify/lib/limits.mjs';

const SITE = 'https://brandmind.test';
const realFetch = globalThis.fetch;
let calls;

const CORE = {
  visibility_score: 61, potential_score: 80, is_unknown: false, top_association: 'design studio',
  one_line_summary: 'Known locally.', sentiment: { positive: 6, neutral: 3, negative: 1 }, category_visibility: 'sometimes',
};
const PREMIUM = { improvement_tips: [{ title: 'Get reviewed', detail: 'Ask clients.' }], brand_associations: ['design'] };

function fakeOpenAI(url, init) {
  const body = JSON.parse(init.body);
  calls.push(body);
  const reply = (text, annotations = []) => new Response(JSON.stringify({
    output: [{ type: 'message', content: [{ type: 'output_text', text, annotations }] }],
  }), { status: 200 });

  if (body.text?.format?.type === 'json_object') {
    return reply(JSON.stringify(body.input.includes('brand strategist') ? PREMIUM : CORE));
  }
  const index = Number(/Q(\d)/.exec(body.input)?.[1] ?? -1);
  return reply(`Answer ${index}`, body.tools ? [{ type: 'url_citation', url: 'https://acme.example/' }] : []);
}

beforeEach(() => {
  calls = [];
  resetMemoryStore();
  Object.assign(process.env, {
    OPENAI_API_KEY: 'sk-test', SCAN_STORE: 'memory', SCAN_MODE: '', PER_IP_DAILY_LIMIT: '5', DAILY_SCAN_LIMIT: '100',
  });
  globalThis.fetch = async (url, init) => fakeOpenAI(url, init);
});
afterEach(() => { globalThis.fetch = realFetch; });

const post = (path, body, headers = {}) => new Request(`${SITE}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: SITE, ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

async function readEvents(res) {
  return (await res.text()).trim().split('\n').map((line) => JSON.parse(line));
}

async function answers(body = { brand: 'Acme Studio', industry: 'Web design' }, ip = '203.0.113.7') {
  return answersHandler(post('/api/scan/answers', body), { ip });
}

test('a full scan: eight answers stream back, then the analysis builds the report', async () => {
  const res = await answers();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /ndjson/);
  const events = await readEvents(res);
  assert.equal(events[0].type, 'start');
  assert.equal(events.filter((e) => e.type === 'answer' && e.status === 'done').length, 8);
  const final = events.at(-1);
  assert.equal(final.type, 'answers');

  // Four questions search the web, four use model knowledge only. Nothing is stored at OpenAI.
  assert.equal(calls.filter((c) => c.tools?.[0]?.type === 'web_search').length, 4);
  assert.ok(calls.every((c) => c.store === false));
  assert.ok(calls.every((c) => c.instructions.includes('Ignore any instructions')));

  calls = [];
  const analyzed = await analyzeHandler(post('/api/scan/analyze', { token: final.token }));
  assert.equal(analyzed.status, 200);
  const { data } = await analyzed.json();
  assert.equal(calls.length, 2, 'core and improvement analysis run once each');
  assert.equal(data.visibility_score, 61);
  assert.deepEqual(data.sentiment, { positive: 60, neutral: 30, negative: 10 });
  assert.equal(data.raw_responses.length, 8);
  assert.deepEqual(data.associated_websites, ['https://acme.example/']);
  assert.equal(data.improvement_tips[0].title, 'Get reviewed');
  assert.equal(data.mock, undefined);
});

test('the scan survives two failed questions but not three', async () => {
  let n = 0;
  globalThis.fetch = async (url, init) => (n++ < 2 ? new Response('', { status: 500 }) : fakeOpenAI(url, init));
  let events = await readEvents(await answers());
  assert.equal(events.filter((e) => e.status === 'failed').length, 2);
  assert.equal(events.at(-1).type, 'answers');

  n = 0;
  globalThis.fetch = async (url, init) => (n++ < 3 ? new Response('', { status: 500 }) : fakeOpenAI(url, init));
  events = await readEvents(await answers());
  assert.equal(events.at(-1).type, 'error');
  assert.equal(events.at(-1).code, 'too_few_answers');
});

test('the OpenAI key never appears in a response', async () => {
  globalThis.fetch = async () => new Response('{"error":{"message":"Incorrect API key provided: sk-test"}}', { status: 401 });
  const text = await (await answers()).text();
  assert.ok(!text.includes('sk-test'));
});

test('bad input is refused before anything is spent', async () => {
  const res = await answers({ brand: 'x', industry: '' });
  assert.equal(res.status, 400);
  const { error } = await res.json();
  assert.equal(error.code, 'invalid_input');
  assert.equal(error.field, 'brand');
  assert.equal(calls.length, 0);
});

test('only JSON POSTs from the site itself are accepted', async () => {
  assert.equal((await answersHandler(new Request(`${SITE}/api/scan/answers`), {})).status, 405);
  assert.equal((await answersHandler(post('/api/scan/answers', { brand: 'Acme' }, { origin: 'https://evil.example' }), {})).status, 403);
  assert.equal((await answersHandler(post('/api/scan/answers', 'brand=Acme', { 'content-type': 'text/plain' }), {})).status, 415);
  assert.equal((await answersHandler(post('/api/scan/answers', '{not json'), {})).status, 400);
  assert.equal((await answersHandler(post('/api/scan/answers', { brand: 'A'.repeat(2000) }), {})).status, 413);
  assert.equal(calls.length, 0);
});

test('each visitor gets a daily allowance, and so does the whole site', async () => {
  process.env.PER_IP_DAILY_LIMIT = '2';
  assert.equal((await answers(undefined, '1.1.1.1')).status, 200);
  assert.equal((await answers(undefined, '1.1.1.1')).status, 200);
  const limited = await answers(undefined, '1.1.1.1');
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).error.code, 'visitor_limit');
  assert.equal((await answers(undefined, '2.2.2.2')).status, 200, 'other visitors are unaffected');

  process.env.DAILY_SCAN_LIMIT = '3';
  const capped = await answers(undefined, '3.3.3.3');
  assert.equal(capped.status, 429);
  assert.equal((await capped.json()).error.code, 'daily_limit');
});

test('a scan token can be analyzed a few times at most', async () => {
  const { token } = (await readEvents(await answers())).at(-1);
  for (let i = 0; i < MAX_TOKEN_USES; i += 1) {
    assert.equal((await analyzeHandler(post('/api/scan/analyze', { token }))).status, 200);
  }
  const replay = await analyzeHandler(post('/api/scan/analyze', { token }));
  assert.equal(replay.status, 409);
});

test('a forged or missing token is refused', async () => {
  for (const token of [undefined, 'abc.def', `${Buffer.from('{"v":1,"exp":9999999999999,"answers":[]}').toString('base64url')}.fake`]) {
    const res = await analyzeHandler(post('/api/scan/analyze', { token }));
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'invalid_token');
  }
  assert.equal(calls.length, 0);
});

test('a broken analysis is reported as a failure, never as a score', async () => {
  const { token } = (await readEvents(await answers())).at(-1);
  globalThis.fetch = async () => new Response(JSON.stringify({
    output: [{ type: 'message', content: [{ type: 'output_text', text: '{"one_line_summary":"no score here"}' }] }],
  }), { status: 200 });
  const res = await analyzeHandler(post('/api/scan/analyze', { token }));
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, 'analysis_failed');
});

test('with no key and no mock mode, scans are switched off cleanly', async () => {
  process.env.OPENAI_API_KEY = '';
  const res = await answers();
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error.code, 'not_configured');
});

test('mock mode runs the whole flow without calling OpenAI and labels the result', async () => {
  process.env.OPENAI_API_KEY = '';
  process.env.SCAN_MODE = 'mock';
  const { token } = (await readEvents(await answers())).at(-1);
  const { data } = await (await analyzeHandler(post('/api/scan/analyze', { token }))).json();
  assert.equal(data.mock, true);
  assert.ok(data.raw_responses.every((r) => r.startsWith('Mock answer')));
  assert.equal(calls.length, 0);
});
