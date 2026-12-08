import './common.js';
import { $, $$, h, mount, observeReveal } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { displayBrand } from '../lib/format.js';
import { buildQuestions, KIND_LABEL } from '../shared/questions.js';
import { validateScanInput } from '../shared/validate.js';
import { runScan } from '../lib/pipeline.js';
import {
  saveReport, setCachedScan, getCachedScan, cooldownRemaining, markScanTime, takePendingScan,
} from '../lib/storage.js';
import { buildPreview } from '../render/preview.js';
import { SAMPLE_REPORT } from '../data/sample-report.js';

// Real stats and messages, kept word for word from the original product.
const FACTS = [
  'Over 900 million people use ChatGPT every week — many ask it to recommend businesses just like yours.',
  "44% of brands scanned on BrandMind score zero AI visibility. Most don't know until they check.",
  "AI chatbots form opinions about your brand from what's written about you across the web — not your own website.",
  'A brand that appears confidently in AI recommendations can see more organic reach than most paid ads.',
  "If AI gets facts about your business wrong, it's almost always because your online presence isn't clear enough for AI to learn from.",
];

const LANDING_TITLE = document.title;
const form = $('#scan-form');
const brandInput = $('#brand');
const industryInput = $('#industry');
const formError = $('#scan-error');

// ---- Hero preview -----------------------------------------------------------
mount($('#hero-preview'), buildPreview(SAMPLE_REPORT));
observeReveal();

// ---- "Try a free scan" links focus the form instead of just jumping ---------
function focusScanForm() {
  $('#scan').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => brandInput.focus({ preventScroll: true }), 350);
}
$$('[data-scan-link]').forEach((link) => link.addEventListener('click', (e) => {
  if (!$('#scan-run').hidden) return; // let the link reload the page mid-scan
  e.preventDefault();
  history.replaceState(null, '', '/#scan');
  focusScanForm();
}));
if (location.hash === '#scan') brandInput.focus();

// ---- Validation: shared/validate.js runs the same rules again on the server ----
const fieldInput = (name) => (name === 'industry' ? industryInput : brandInput);

function showFormError(problem) {
  [brandInput, industryInput].forEach((el) => el.removeAttribute('aria-invalid'));
  if (!problem) { formError.hidden = true; return; }
  problem.field.setAttribute('aria-invalid', 'true');
  mount(formError, icon('alert'), problem.message);
  formError.hidden = false;
  problem.field.focus();
}

[brandInput, industryInput].forEach((el) => el.addEventListener('input', () => {
  if (el.getAttribute('aria-invalid')) showFormError(null);
}));

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const result = validateScanInput({ brand: brandInput.value, industry: industryInput.value });
  if (!result.ok) { showFormError({ field: fieldInput(result.field), message: result.message }); return; }
  const { brand, industry } = result.value;
  const wait = cooldownRemaining();
  if (wait > 0) {
    showFormError({ field: brandInput, message: `Please wait ${wait}s before starting another scan.` });
    return;
  }
  showFormError(null);
  startScan({ brand, industry });
});

// ---- Scan run view ------------------------------------------------------------
const run = {
  section: $('#scan-run'),
  title: $('#run-title'),
  eyebrow: $('#run-eyebrow'),
  industry: $('#run-industry'),
  elapsed: $('#run-elapsed'),
  progress: $('#run-progress'),
  progressbar: $('.progress'),
  qlist: $('#qlist'),
  gatherDetail: $('#gather-detail'),
  analyzeDetail: $('#analyze-detail'),
  error: $('#run-error'),
  errorTitle: $('#run-error-title'),
  errorMsg: $('#run-error-msg'),
  retry: $('#run-retry'),
  fact: $('#fact-text'),
};

let timers = [];
let lastScan = null;

function setProgress(pct) {
  const value = Math.round(Math.max(0, Math.min(100, pct)));
  run.progress.style.setProperty('--value', `${value}%`);
  run.progressbar.setAttribute('aria-valuenow', String(value));
}

function setStep(step, status) {
  const li = $(`.pipeline__step[data-step="${step}"]`);
  li.classList.toggle('is-active', status === 'active');
  li.classList.toggle('is-done', status === 'done');
  const dot = li.querySelector('.status');
  dot.className = `status ${status === 'active' ? 'is-active' : status === 'done' ? 'is-done' : status === 'failed' ? 'is-failed' : ''}`;
}

function renderQuestionList(brand, industry) {
  const questions = buildQuestions(displayBrand(brand), industry);
  mount(run.qlist, questions.map((q) => h('li', { class: 'qlist__item', dataset: { index: String(q.index) } },
    h('span', { class: 'status status--sm' }, icon('check')),
    h('span', { class: 'qlist__label' }, q.label),
    h('span', { class: `badge qlist__kind ${q.kind === 'search' ? 'badge--accent' : ''}` },
      h('span', { class: 'qlist__kind-long' }, KIND_LABEL[q.kind]),
      h('span', { class: 'qlist__kind-short', 'aria-hidden': 'true' }, q.kind === 'search' ? 'Web' : 'Model')))));
}

function startFacts() {
  let i = Math.floor(Math.random() * FACTS.length);
  run.fact.textContent = FACTS[i];
  timers.push(setInterval(() => {
    run.fact.classList.add('is-fading');
    setTimeout(() => {
      i = (i + 1) % FACTS.length;
      run.fact.textContent = FACTS[i];
      run.fact.classList.remove('is-fading');
    }, 250);
  }, 7000));
}

function stopTimers() {
  timers.forEach(clearInterval);
  timers = [];
}

const ANALYZE_DETAIL = $('#analyze-detail').textContent;

function enterRunView({ brand, industry }) {
  $$('[data-landing]').forEach((el) => { el.hidden = true; });
  run.section.hidden = false;
  run.error.hidden = true;
  document.documentElement.classList.add('is-scanning');
  run.eyebrow.textContent = 'Scanning';
  run.title.textContent = displayBrand(brand);
  run.industry.textContent = industry || 'General business';
  ['prepare', 'gather', 'analyze', 'report'].forEach((s) => {
    setStep(s, 'pending');
    $(`.pipeline__step[data-step="${s}"]`).classList.remove('is-failed');
  });
  run.gatherDetail.textContent = '0 of 8 answered';
  run.analyzeDetail.textContent = ANALYZE_DETAIL;
  renderQuestionList(brand, industry);
  setProgress(2);
  document.title = `Scanning ${displayBrand(brand)} | BrandMind`;
  window.scrollTo({ top: 0 });
  run.title.focus({ preventScroll: true });

  const started = performance.now();
  run.elapsed.textContent = '0s';
  timers.push(setInterval(() => {
    run.elapsed.textContent = `${Math.floor((performance.now() - started) / 1000)}s`;
  }, 1000));
  startFacts();
}

function exitRunView() {
  stopTimers();
  run.section.hidden = true;
  document.documentElement.classList.remove('is-scanning');
  $('[data-landing]').forEach((el) => { el.hidden = false; });
  document.title = LANDING_TITLE;
}

const ERROR_TITLES = {
  unavailable: 'Live scans are switched off right now',
  rate_limited: "You've reached the scan limit",
  network: 'The connection dropped',
};

function showRunError(err) {
  if (err?.code === 'invalid_input') {
    // The server's copy of the rules caught something: show it on the form.
    exitRunView();
    $('#scan').scrollIntoView({ block: 'start' });
    showFormError({ field: fieldInput(err.field), message: err.message });
    return;
  }
  stopTimers();
  run.eyebrow.textContent = 'Scan stopped';
  ['prepare', 'gather', 'analyze', 'report'].forEach((s) => {
    const li = $(`.pipeline__step[data-step="${s}"]`);
    if (li.classList.contains('is-active')) { setStep(s, 'failed'); li.classList.add('is-failed'); }
  });
  // When trying again can't help, the sample report becomes the main way forward.
  const noRetry = err?.code === 'unavailable' || err?.code === 'rate_limited';
  run.errorTitle.textContent = ERROR_TITLES[err?.code] || "We couldn't finish this scan";
  run.errorMsg.textContent = err?.message || 'Something went wrong. Please try again in a moment.';
  run.retry.hidden = noRetry;
  $('#run-sample').className = `btn ${noRetry ? 'btn-primary' : 'btn-secondary'}`;
  run.error.hidden = false;
  document.documentElement.classList.remove('is-scanning');
  run.error.scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.title = 'Scan stopped | BrandMind';
}

let answered = 0;
const retrying = new Set();

const gatherText = () => `${answered} of 8 answered${retrying.size ? ` · retrying ${retrying.size}` : ''}`;

function onEvent(event) {
  if (event.type === 'step' && event.status === 'retrying') {
    // The step keeps its spinner; the detail line says why it's taking longer.
    if (event.step === 'analyze') run.analyzeDetail.textContent = "The first try didn't finish, so the analysis is running once more";
    return;
  }
  if (event.type === 'cached') {
    ['prepare', 'gather', 'analyze', 'report'].forEach((s) => setStep(s, 'done'));
    run.gatherDetail.textContent = "This brand was scanned in the last 24 hours, so that report was reused. It didn't use one of your free scans.";
    setProgress(100);
    return;
  }
  if (event.type === 'step') {
    setStep(event.step, event.status);
    if (event.step === 'prepare' && event.status === 'done') setProgress(6);
    if (event.step === 'analyze' && event.status === 'active') setProgress(78);
    if (event.step === 'analyze' && event.status === 'done') setProgress(94);
    if (event.step === 'report' && event.status === 'done') setProgress(100);
  }
  if (event.type === 'answer') {
    const item = $(`.qlist__item[data-index="${event.index}"] .status`, run.qlist);
    if (event.status === 'retrying') {
      retrying.add(event.index);
      item?.classList.add('is-retrying');
    } else {
      retrying.delete(event.index);
      item?.classList.remove('is-retrying');
      item?.classList.add(event.status === 'done' ? 'is-done' : 'is-failed');
      if (event.status === 'failed') item?.replaceChildren(icon('x'));
      if (event.status === 'done') {
        answered += 1;
        setProgress(6 + answered * 9);
      }
    }
    run.gatherDetail.textContent = gatherText();
  }
}

async function startScan(scan) {
  lastScan = scan;
  answered = 0;
  retrying.clear();
  enterRunView(scan);
  try {
    let data = getCachedScan(scan.brand, scan.industry);
    if (data) {
      ['prepare', 'gather', 'analyze', 'report'].forEach((s) => setStep(s, 'done'));
      run.gatherDetail.textContent = 'Reused a scan from the last hour';
      setProgress(100);
    } else {
      data = await runScan(scan, onEvent);
      setCachedScan(scan.brand, scan.industry, data);
      markScanTime();
    }
    // A locked report holds only the free half; the server keeps the rest until it's paid for.
    const unlocked = !data?.locked;
    const record = saveReport({ ...scan, data, unlocked });
    stopTimers();
    if (record) {
      location.assign(`/report.html?id=${encodeURIComponent(record.id)}`);
    } else {
      // Storage is full or blocked: hand the result over for this tab only.
      sessionStorage.setItem('bm_unsaved_report', JSON.stringify({ ...scan, data, ts: Date.now(), unlocked }));
      location.assign('/report.html?id=unsaved');
    }
  } catch (err) {
    // Expected states (scans paused, rate limited) are shown to the user, not logged as bugs.
    if (!['unavailable', 'rate_limited', 'invalid_input'].includes(err?.code)) console.error(err);
    showRunError(err);
  }
}

run.retry.addEventListener('click', () => { if (lastScan) startScan(lastScan); });

// ---- "Scan a competitor" hand-off from the report page ------------------------
const pending = takePendingScan();
if (pending?.brand) {
  brandInput.value = pending.brand;
  industryInput.value = pending.industry || '';
  if (pending.autostart) form.requestSubmit();
}
