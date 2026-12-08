// The paywall, end to end: a scan with payments on, Stripe Checkout, and the
// unlock. OpenAI and Stripe are both replaced by fake fetches, so the real
// request code runs offline and for free. The point of every test here: the
// paid half of a report only leaves the server after Stripe says it was paid.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import answersHandler from '../netlify/functions/scan-answers.mjs';
import analyzeHandler from '../netlify/functions/scan-analyze.mjs';
import checkoutHandler from '../netlify/functions/checkout.mjs';
import unlockHandler from '../netlify/functions/unlock.mjs';
import { resetMemoryStores } from '../netlify/lib/store.mjs';
import { retryTiming } from '../netlify/lib/openai.mjs';
import { runtimeConfig } from '../netlify/lib/payments.mjs';
import { runtimeConfigSource } from '../scripts/write-runtime-config.mjs';
import { HIDDEN_NAME, mergePremium, PREMIUM_FIELDS, splitReport } from '../public/js/shared/premium.js';
import { buildQuestions } from '../public/js/shared/questions.js';
import { EXAMPLES } from '../public/js/data/examples.js';
import { shapeDeep, shapePremium } from '../netlify/lib/report.mjs';
import { EFFORT_LEVELS, IMPACT_LEVELS } from '../netlify/lib/schemas.mjs';

Object.assign(retryTiming, { baseMs: 1, maxMs: 5, minAttemptMs: 1 });

const SITE = 'https://brandmind.test';
const STRIPE_KEY = 'sk_test_not-a-real-key-only-for-tests';
const PROMPTS = buildQuestions('Acme Studio', 'Web design').map((q) => q.prompt);
const realFetch = globalThis.fetch;

const CORE = {
  signals: { knowledge: 'basic', knowledge_reason: 'Knows the basics.', consistency: 'high', consistency_reason: 'Answers agree.' },
  top_association: 'design studio',
  one_line_summary: 'Known locally.',
  sentiment: { positive: 6, neutral: 3, negative: 1 },
  category_visibility: 'sometimes',
  brand_confusion: 'Acme Studios Ltd',
};
const tips = ['One', 'Two', 'Three', 'Four', 'Five'].map((t) => ({ title: `Fix ${t}`, detail: 'Do it.', impact: 'high', effort: 'quick' }));
const REPLIES = {
  improvement: { improvement_tips: tips, brand_associations: ['design'], full_summary: 'The whole picture.' },
  deep: {
    question_insights: [{ question: 1, verdict: 'strong', takeaway: 'Good.' }],
    competitors: [{ name: 'Rival Studio', why: 'Named too.' }],
    claims: [{ claim: 'You design websites.', question: 1 }],
    content_ideas: [{ title: 'Our process', why: 'A gap.' }],
  },
};

// ---- Fake Stripe ----------------------------------------------------------------
let stripe; // { sessions: Map, calls: [] }

function stripeSession(id, fields) {
  return { id, object: 'checkout.session', url: `https://checkout.stripe.com/c/pay/${id}`, payment_status: 'unpaid', ...fields };
}

function fakeStripe(url, init = {}) {
  const { pathname } = new URL(url);
  stripe.calls.push({ method: init.method ?? 'GET', pathname, auth: init.headers?.authorization, body: init.body?.toString() ?? '' });
  if (init.headers?.authorization !== `Bearer ${STRIPE_KEY}`) return Response.json({ error: { message: 'Invalid API Key' } }, { status: 401 });
  if (stripe.down) return Response.json({ error: { message: 'Stripe is having a moment' } }, { status: 500 });
  if (init.method === 'POST' && pathname === '/v1/checkout/sessions') {
    const form = new URLSearchParams(init.body.toString());
    const id = `cs_test_${String(stripe.sessions.size + 1).padStart(12, 'a')}`;
    const session = stripeSession(id, {
      client_reference_id: form.get('client_reference_id'),
      metadata: { report_id: form.get('metadata[report_id]'), plan: form.get('metadata[plan]') },
      amount_total: Number(form.get('line_items[0][price_data][unit_amount]')),
      success_url: form.get('success_url'),
    });
    stripe.sessions.set(id, session);
    return Response.json(session);
  }
  const match = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(pathname);
  if (match && stripe.sessions.has(match[1])) return Response.json(stripe.sessions.get(match[1]));
  return Response.json({ error: { message: 'No such session' } }, { status: 404 });
}
const pay = (sessionId) => { stripe.sessions.get(sessionId).payment_status = 'paid'; };
const stripeReads = () => stripe.calls.filter((c) => c.method === 'GET').length;

function fakeOpenAI(url, init) {
  const body = JSON.parse(init.body);
  const format = body.text?.format;
  const text = format?.type === 'json_schema'
    ? JSON.stringify(REPLIES[format.name] ?? CORE)
    : `Answer ${PROMPTS.indexOf(body.input)}. Rival Studio comes up too.`;
  return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text, annotations: [] }] }] }), { status: 200 });
}

beforeEach(() => {
  resetMemoryStores();
  stripe = { sessions: new Map(), calls: [], down: false };
  Object.assign(process.env, {
    OPENAI_API_KEY: 'sk-test', SCAN_STORE: 'memory', SCAN_MODE: '', SCAN_CACHE_HOURS: '',
    PER_IP_DAILY_LIMIT: '5', DAILY_SCAN_LIMIT: '100',
    STRIPE_SECRET_KEY: STRIPE_KEY, PAYMENTS_MODE: '', PRICE_CENTS: '', BUNDLE_PRICE_CENTS: '', BUNDLE_SIZE: '',
  });
  globalThis.fetch = async (url, init) => (String(url).startsWith('https://api.stripe.com/') ? fakeStripe(url, init) : fakeOpenAI(url, init));
});
afterEach(() => { globalThis.fetch = realFetch; });

const post = (path, body) => new Request(`${SITE}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: SITE },
  body: JSON.stringify(body),
});

async function scan(brand = 'Acme Studio', ip = '203.0.113.7') {
  const res = await answersHandler(post('/api/scan/answers', { brand, industry: 'Web design' }), { ip });
  const events = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  const last = events.at(-1);
  if (last.type === 'report') return last.data;
  return (await (await analyzeHandler(post('/api/scan/analyze', { token: last.token }))).json()).data;
}

const checkout = async (reportId, plan = 'single', returnId = 'abc123') => {
  const res = await checkoutHandler(post('/api/checkout', { reportId, returnId, plan }));
  return { status: res.status, body: await res.json() };
};
const unlock = async (reportId, sessionId) => {
  const res = await unlockHandler(post('/api/unlock', { reportId, sessionId }));
  return { status: res.status, body: await res.json() };
};

// ---- The split ----------------------------------------------------------------------

test('with payments on, a scan sends only the free half and a report id', async () => {
  const data = await scan();
  assert.equal(data.locked, true);
  assert.match(data.report_id, /^[0-9a-f-]{36}$/);
  for (const field of PREMIUM_FIELDS.filter((f) => f !== 'improvement_tips')) {
    assert.equal(data[field], undefined, `${field} must not be sent before payment`);
  }
  assert.equal(data.improvement_tips.length, 1, 'only the #1 fix is free');
  assert.equal(data.brand_confusion, HIDDEN_NAME, 'who you are confused with is paid');
  assert.deepEqual(data.premium_summary, {
    fixes: 5, steps: 0, content_ideas: 1, competitors: 1, questions: 1, claims: 1, answers: 8, confusion: true,
  });
});

test('the free half shows the same score as the full report', async () => {
  process.env.STRIPE_SECRET_KEY = '';
  const full = await scan(); // payments off: the whole report, now in the shared cache
  process.env.STRIPE_SECRET_KEY = STRIPE_KEY;
  const free = await scan('Acme Studio', '198.51.100.9');
  assert.equal(free.locked, true);
  assert.equal(free.visibility_score, full.visibility_score);
  assert.equal(free.potential_score, full.potential_score);
});

test('every visitor gets their own report id, even from the shared cache', async () => {
  const first = await scan();
  const again = await scan('acme studio', '198.51.100.9');
  assert.notEqual(again.report_id, first.report_id);
  assert.equal(again.locked, true);
  assert.equal(again.raw_responses, undefined, 'the cache never leaks the paid half');
});

test('splitting and merging gives back the whole report', () => {
  const full = { visibility_score: 50, brand_confusion: 'X Co', improvement_tips: [{ title: 'a' }, { title: 'b' }], raw_responses: ['r'], top_association: 'y' };
  const { free, premium } = splitReport(full);
  assert.deepEqual(mergePremium(free, premium), { ...full, premium_summary: free.premium_summary });
});

// ---- Checkout -------------------------------------------------------------------------

test('checkout creates a Stripe session for this report, at the set price', async () => {
  const { report_id: reportId } = await scan();
  const { status, body } = await checkout(reportId);
  assert.equal(status, 200);
  assert.match(body.url, /^https:\/\/checkout\.stripe\.com\//);
  const created = stripe.calls.find((c) => c.method === 'POST');
  const form = new URLSearchParams(created.body);
  assert.equal(form.get('mode'), 'payment');
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '400');
  assert.equal(form.get('metadata[report_id]'), reportId);
  assert.equal(form.get('client_reference_id'), reportId);
  assert.equal(form.get('success_url'), `${SITE}/report.html?id=abc123&session_id={CHECKOUT_SESSION_ID}`);
  assert.equal(form.get('cancel_url'), `${SITE}/report.html?id=abc123&checkout=cancelled`);
});

test('the bundle is charged at the bundle price, and PRICE_CENTS changes the single price', async () => {
  process.env.PRICE_CENTS = '500';
  const { report_id: reportId } = await scan();
  await checkout(reportId, 'single');
  await checkout(reportId, 'bundle');
  const amounts = stripe.calls.filter((c) => c.method === 'POST').map((c) => new URLSearchParams(c.body).get('line_items[0][price_data][unit_amount]'));
  assert.deepEqual(amounts, ['500', '1000']);
});

test('checkout refuses bad ids, unknown reports and unknown plans', async () => {
  assert.equal((await checkout('not-a-uuid')).status, 400);
  assert.equal((await checkout('6f1c2b8e-1d2a-4c3b-9e4f-0a1b2c3d4e5f')).status, 404);
  const { report_id: reportId } = await scan();
  assert.equal((await checkout(reportId, 'lifetime')).status, 400);
  assert.equal((await checkout(reportId, 'single', '../evil')).status, 400);
  assert.equal(stripe.calls.length, 0, 'Stripe is never called for a bad request');
});

test('a Stripe outage is reported plainly, without leaking the key', async () => {
  const { report_id: reportId } = await scan();
  stripe.down = true;
  const { status, body } = await checkout(reportId);
  assert.equal(status, 502);
  assert.match(body.error.message, /haven't been charged/);
  assert.ok(!JSON.stringify(body).includes(STRIPE_KEY));
});

// ---- Unlock ------------------------------------------------------------------------------

test('nothing is released until Stripe says the session is paid', async () => {
  const { report_id: reportId } = await scan();
  const { body: { sessionId } } = await checkout(reportId);

  const early = await unlock(reportId, sessionId);
  assert.equal(early.status, 402);
  assert.equal(early.body.data, undefined);

  pay(sessionId);
  const paid = await unlock(reportId, sessionId);
  assert.equal(paid.status, 200);
  assert.equal(paid.body.data.raw_responses.length, 8);
  assert.equal(paid.body.data.improvement_tips.length, 5);
  assert.equal(paid.body.data.brand_confusion, 'Acme Studios Ltd');
  assert.equal(paid.body.credits, undefined, 'a single payment has no credits');

  // Opening the link again works without asking Stripe again.
  const readsBefore = stripeReads();
  assert.equal((await unlock(reportId, sessionId)).status, 200);
  assert.equal(stripeReads(), readsBefore);
});

test("one report's payment never unlocks another report", async () => {
  const a = (await scan('Acme Studio')).report_id;
  const b = (await scan('Other Studio')).report_id;
  const { body: { sessionId } } = await checkout(a);
  pay(sessionId);
  const res = await unlock(b, sessionId);
  assert.equal(res.status, 402);
  assert.equal(res.body.data, undefined);
});

test('made-up, malformed and unknown session ids are refused', async () => {
  const { report_id: reportId } = await scan();
  assert.equal((await unlock(reportId, 'cs_test_doesnotexist000')).status, 502); // Stripe 404 -> can't confirm
  assert.equal((await unlock(reportId, 'paid')).status, 400);
  assert.equal((await unlock(reportId, `mock_single_${reportId}`)).status, 402, 'mock ids mean nothing when Stripe is real');
  assert.ok(!stripe.calls.some((c) => c.pathname.includes('mock_')), 'and are never sent to Stripe');
});

test('a bundle unlocks this report plus two more, counted on the server', async () => {
  const ids = [];
  for (const brand of ['Acme Studio', 'Second Studio', 'Third Studio', 'Fourth Studio']) ids.push((await scan(brand)).report_id);
  const { body: { sessionId } } = await checkout(ids[0], 'bundle');
  pay(sessionId);

  assert.equal((await unlock(ids[0], sessionId)).body.credits, 2);
  assert.equal((await unlock(ids[0], sessionId)).body.credits, 2, 'reopening a report uses no credit');
  assert.equal((await unlock(ids[1], sessionId)).body.credits, 1);
  assert.equal((await unlock(ids[2], sessionId)).body.credits, 0);
  const fourth = await unlock(ids[3], sessionId);
  assert.equal(fourth.status, 402);
  assert.equal(fourth.body.error.code, 'no_credits');
});

// ---- Off and mock ------------------------------------------------------------------------

test('with no Stripe key, payments are off and the whole report is sent', async () => {
  process.env.STRIPE_SECRET_KEY = '';
  const data = await scan();
  assert.equal(data.locked, undefined);
  assert.equal(data.raw_responses.length, 8);
  assert.equal((await checkout('6f1c2b8e-1d2a-4c3b-9e4f-0a1b2c3d4e5f')).status, 404);
});

test('mock payments run the whole flow without Stripe', async () => {
  Object.assign(process.env, { STRIPE_SECRET_KEY: '', PAYMENTS_MODE: 'mock' });
  const { report_id: reportId } = await scan();
  const { body } = await checkout(reportId);
  assert.equal(body.url, `${SITE}/report.html?id=abc123&session_id=mock_single_${reportId}`);
  assert.equal((await unlock(reportId, body.sessionId)).status, 200);
  assert.equal(stripe.calls.length, 0);
});

test('mock payments are ignored outside local development, so a stray setting gives nothing away', async () => {
  // On Netlify the store is Blobs, not memory: PAYMENTS_MODE=mock there means payments are simply off.
  Object.assign(process.env, { STRIPE_SECRET_KEY: '', PAYMENTS_MODE: 'mock', SCAN_STORE: '' });
  const id = '6f1c2b8e-1d2a-4c3b-9e4f-0a1b2c3d4e5f';
  assert.equal(runtimeConfig().payments, false);
  assert.equal((await checkout(id)).status, 404);
  assert.equal((await unlock(id, `mock_single_${id}`)).status, 404);
});

test('the browser config says whether payments are on, and never holds a key', () => {
  assert.deepEqual(runtimeConfig(), { payments: true, price: 4, bundlePrice: 10, bundleSize: 3, freeScansPerDay: 5 });
  assert.ok(!runtimeConfigSource().includes(STRIPE_KEY));
  process.env.STRIPE_SECRET_KEY = '';
  process.env.BUNDLE_SIZE = '0';
  assert.deepEqual(runtimeConfig(), { payments: false, price: 4, bundlePrice: null, bundleSize: 0, freeScansPerDay: 5 });
});

// ---- The fictional examples ----------------------------------------------------------

test('every fictional example is a complete paid report the real pipeline could have made', () => {
  for (const { id, brand, data } of EXAMPLES) {
    assert.equal(data.locked, undefined, `${id} shows every paid section`);
    assert.equal(data.raw_responses.length, 8, `${id} has all eight answers`);
    // The server's own clean-up keeps every fix, insight and competitor as written.
    const tipsKept = shapePremium({ improvement_tips: data.improvement_tips }).improvement_tips;
    assert.equal(tipsKept.length, 5, `${id} has five fixes`);
    for (const tip of tipsKept) {
      assert.ok(IMPACT_LEVELS.includes(tip.impact) && EFFORT_LEVELS.includes(tip.effort), `${id}: "${tip.title}" is rated`);
    }
    const deep = shapeDeep(data, { brand, answers: data.raw_responses });
    assert.equal(deep.question_insights.length, 8, `${id} has a verdict on every question`);
    assert.deepEqual(deep.competitors.map((c) => c.name), (data.competitors ?? []).map((c) => c.name),
      `${id}: every competitor is named in its answers, as the live check requires`);
    assert.ok(deep.content_ideas.length > 0, `${id} has content ideas`);
  }
});
