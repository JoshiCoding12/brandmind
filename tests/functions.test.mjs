// End-to-end tests of both scan functions, with OpenAI replaced by a fake
// fetch so they run offline, for free, in a few seconds.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import answersHandler from '../netlify/functions/scan-answers.mjs';
import analyzeHandler from '../netlify/functions/scan-analyze.mjs';
import { MAX_TOKEN_USES } from '../netlify/lib/limits.mjs';
import { resetMemoryStores } from '../netlify/lib/store.mjs';
import { retryTiming } from '../netlify/lib/openai.mjs';
import { readCachedReport, writeCachedReport } from '../netlify/lib/cache.mjs';
import { buildQuestions } from '../public/js/shared/questions.js';

// Retries keep their logic but lose their waiting, so the suite stays fast.
Object.assign(retryTiming, { baseMs: 1, maxMs: 5, minAttemptMs: 1 });

const SITE = 'https://brandmind.test';
const PROMPTS = buildQuestions('Acme Studio', 'Web design').map((q) => q.prompt);
const realFetch = globalThis.fetch;
let calls;

const CORE = {
  signals: { knowledge: 'basic', knowledge_reason: 'Knows the basics.', consistency: 'high', consistency_reason: 'Answers agree.' },
  top_association: 'design studio',
  one_line_summary: 'Known locally.',
  sentiment: { positive: 6, neutral: 3, negative: 1 },
  category_visibility: 'sometimes',
  brand_confusion: null,
};
const PREMIUM = { improvement_tips: [{ title: 'Get reviewed', detail: 'Ask clients.', impact: 'high', effort: 'quick' }], brand_associations: ['design'] };
const DEEP = {
  question_insights: [{ question: 1, verdict: 'strong', takeaway: 'AI knows you.' }],
  // Rival Studio is named in the answers; Invented Co is not, so it must be dropped.
  competitors: [{ name: 'Rival Studio', why: 'Named too.' }, { name: 'Invented Co', why: 'Made up.' }],
  claims: [{ claim: 'You design websites.', question: 1 }],
  content_ideas: [{ title: 'Our process', why: 'AI has no detail on it.' }],
};
const REPLIES = { improvement: PREMIUM, deep: DEEP };

const modelReply = (text, { annotations = [], ...extra } = {}) => new Response(JSON.stringify({
  ...extra,
  output: [{ type: 'message', content: [{ type: 'output_text', text, annotations }] }],
}), { status: 200 });

function fakeOpenAI(url, init) {
  const body = JSON.parse(init.body);
  calls.push(body);
  const format = body.text?.format;
  if (format?.type === 'json_schema') return modelReply(JSON.stringify(REPLIES[format.name] ?? CORE));
  const index = PROMPTS.indexOf(body.input);
  return modelReply(`Answer ${index}. Rival Studio comes up too.`, { annotations: body.tools ? [{ type: 'url_citation', url: 'https://acme.example/' }] : [] });
}

beforeEach(() => {
  calls = [];
  resetMemoryStores();
  Object.assign(process.env, {
    OPENAI_API_KEY: 'sk-test', SCAN_STORE: 'memory', SCAN_MODE: '', SCAN_MOCK_FLAKY: '', SCAN_CACHE_HOURS: '',
    PER_IP_DAILY_LIMIT: '5', DAILY_SCAN_LIMIT: '100', STRIPE_SECRET_KEY: '', PAYMENTS_MODE: '',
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

async function fullScan(body, ip) {
  const { token } = (await readEvents(await answers(body, ip))).at(-1);
  return (await analyzeHandler(post('/api/scan/analyze', { token }))).json();
}

const formatName = (init) => JSON.parse(init.body).text?.format?.name;

// ---- The happy path ------------------------------------------------------------------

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
  assert.equal(calls.length, 3, 'the core, improvement and deep analyses run once each');
  assert.deepEqual(calls.map((c) => c.text.format.name).sort(), ['core', 'deep', 'improvement']);
  assert.ok(calls.every((c) => c.text.format.type === 'json_schema' && c.text.format.strict === true));
  // basic 16 + sometimes 12 + 60% positive 12 + one cited site 3 + high 20
  assert.equal(data.visibility_score, 63);
  assert.equal(data.signals.knowledge, 'basic');
  assert.deepEqual(data.sentiment, { positive: 60, neutral: 30, negative: 10 });
  assert.equal(data.raw_responses.length, 8);
  assert.deepEqual(data.associated_websites, ['https://acme.example/']);
  assert.deepEqual(data.improvement_tips[0], { title: 'Get reviewed', detail: 'Ask clients.', impact: 'high', effort: 'quick' });
  assert.deepEqual(data.competitors.map((c) => c.name), ['Rival Studio'], 'a competitor missing from the answers is dropped');
  assert.equal(data.question_insights[0].verdict, 'strong');
  assert.equal(data.locked, undefined, 'with payments off, the whole report is sent');
  assert.ok(!Number.isNaN(Date.parse(data.generated_at)));
  assert.equal(data.mock, undefined);
});

// ---- Retries and partial failure ------------------------------------------------------

test('a question that fails once is retried, and the scan completes', async () => {
  const failedOnce = new Set();
  globalThis.fetch = async (url, init) => {
    const { input } = JSON.parse(init.body);
    if (PROMPTS.slice(0, 2).includes(input) && !failedOnce.has(input)) {
      failedOnce.add(input);
      return new Response('', { status: 503 });
    }
    return fakeOpenAI(url, init);
  };
  const events = await readEvents(await answers());
  assert.deepEqual(events.filter((e) => e.status === 'retrying').map((e) => e.index).sort(), [0, 1]);
  assert.equal(events.filter((e) => e.status === 'done').length, 8);
  assert.equal(events.at(-1).type, 'answers');
});

test('a question that keeps failing is given up on, and the scan survives two but not three', async () => {
  let broken = new Set(PROMPTS.slice(0, 2));
  globalThis.fetch = async (url, init) => (broken.has(JSON.parse(init.body).input) ? new Response('', { status: 500 }) : fakeOpenAI(url, init));
  let events = await readEvents(await answers());
  assert.equal(events.filter((e) => e.status === 'retrying').length, 4, 'two retries for each failing question');
  assert.equal(events.filter((e) => e.status === 'failed').length, 2);
  assert.equal(events.at(-1).type, 'answers');

  broken = new Set(PROMPTS.slice(0, 3));
  events = await readEvents(await answers());
  assert.equal(events.at(-1).type, 'error');
  assert.equal(events.at(-1).code, 'too_few_answers');
});

test('a cut-off analysis is asked for again and then succeeds', async () => {
  const { token } = (await readEvents(await answers())).at(-1);
  let coreCalls = 0;
  globalThis.fetch = async (url, init) => {
    if (formatName(init) === 'core' && coreCalls++ === 0) {
      return modelReply('{"signals": {"knowl', { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } });
    }
    return fakeOpenAI(url, init);
  };
  const res = await analyzeHandler(post('/api/scan/analyze', { token }));
  assert.equal(res.status, 200);
  assert.equal(coreCalls, 2);
  assert.equal((await res.json()).data.visibility_score, 63);
});

test('an unusable analysis is retried once, then reported as a failure, never as a score', async () => {
  const { token } = (await readEvents(await answers())).at(-1);
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(JSON.parse(init.body));
    return modelReply('{"one_line_summary":"no signals here"}');
  };
  const res = await analyzeHandler(post('/api/scan/analyze', { token }));
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, 'analysis_failed');
  assert.equal(calls.filter((c) => c.text.format.name === 'core').length, 2, 'one retry, then give up');
});

test('a refusal is not retried', async () => {
  const { token } = (await readEvents(await answers())).at(-1);
  let coreCalls = 0;
  globalThis.fetch = async (url, init) => {
    if (formatName(init) !== 'core') return fakeOpenAI(url, init);
    coreCalls += 1;
    return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No.' }] }] }), { status: 200 });
  };
  assert.equal((await analyzeHandler(post('/api/scan/analyze', { token }))).status, 502);
  assert.equal(coreCalls, 1);
});

// ---- Shared result cache --------------------------------------------------------------

test('a finished report is shared for a day: no OpenAI calls and no free scan used', async () => {
  process.env.PER_IP_DAILY_LIMIT = '1';
  const { data } = await fullScan(undefined, '4.4.4.4');
  calls = [];

  // The same brand, typed differently, from a visitor with no free scans left.
  const res = await answers({ brand: 'acme studio', industry: 'WEB DESIGN' }, '4.4.4.4');
  assert.equal(res.status, 200);
  const events = await readEvents(res);
  assert.deepEqual(events.map((e) => e.type), ['start', 'report']);
  assert.equal(events[1].cached, true);
  assert.deepEqual(events[1].data, data);
  assert.equal(calls.length, 0);

  // Any other brand still needs a free scan.
  assert.equal((await answers({ brand: 'Other Studio', industry: 'Web design' }, '4.4.4.4')).status, 429);
});

test('a partial report is never shared', async () => {
  for (const missing of ['improvement', 'deep']) {
    resetMemoryStores();
    globalThis.fetch = async (url, init) => (formatName(init) === missing ? new Response('', { status: 400 }) : fakeOpenAI(url, init));
    const { data } = await fullScan();
    assert.equal(data.visibility_score, 63, `the report still works without the ${missing} analysis`);
    assert.equal(await readCachedReport('Acme Studio', 'Web design'), null);
  }
});

test('cached reports expire, mock reports are never stored, and SCAN_CACHE_HOURS=0 turns it off', async () => {
  const hour = 60 * 60 * 1000;
  await writeCachedReport('Acme', 'Design', { visibility_score: 50 }, { now: 0 });
  assert.deepEqual(await readCachedReport('Acme', 'Design', { now: 23 * hour }), { visibility_score: 50 });
  assert.equal(await readCachedReport('Acme', 'Design', { now: 25 * hour }), null);

  await writeCachedReport('Mocked', 'Design', { mock: true });
  assert.equal(await readCachedReport('Mocked', 'Design'), null);

  process.env.SCAN_CACHE_HOURS = '0';
  await writeCachedReport('Off', 'Design', { visibility_score: 50 });
  assert.equal(await readCachedReport('Acme', 'Design', { now: 1 }), null);
  process.env.SCAN_CACHE_HOURS = '';
  assert.equal(await readCachedReport('Off', 'Design'), null);
});

// ---- Safety and limits ----------------------------------------------------------------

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

test('with no key and no mock mode, scans are switched off cleanly', async () => {
  process.env.OPENAI_API_KEY = '';
  const res = await answers();
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error.code, 'not_configured');
});

// ---- Mock mode ------------------------------------------------------------------------

test('mock mode runs the whole flow without calling OpenAI and labels the result', async () => {
  process.env.OPENAI_API_KEY = '';
  process.env.SCAN_MODE = 'mock';
  const { data } = await fullScan();
  assert.equal(data.mock, true);
  assert.ok(data.raw_responses.every((r) => r.startsWith('Mock answer')));
  assert.ok(Number.isInteger(data.visibility_score), 'scored by the same rubric as a live scan');
  assert.equal(calls.length, 0);
  assert.equal(await readCachedReport('Acme Studio', 'Web design'), null, 'mock reports are never shared');
});

test('flaky mock mode shows the retry path, still without calling OpenAI', async () => {
  Object.assign(process.env, { OPENAI_API_KEY: '', SCAN_MODE: 'mock', SCAN_MOCK_FLAKY: '1' });
  const events = await readEvents(await answers());
  assert.deepEqual(events.filter((e) => e.status === 'retrying').map((e) => e.index).sort(), [2, 5]);
  assert.equal(events.filter((e) => e.status === 'done').length, 8);
  assert.equal(calls.length, 0);
});
