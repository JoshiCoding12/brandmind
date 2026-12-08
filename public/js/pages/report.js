import './common.js';
import { $, $$, h, mount, countUp, toast, prefersReducedMotion } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { displayBrand, clampScore } from '../lib/format.js';
import { getReport, updateReport, setPendingScan } from '../lib/storage.js';
import { buildReport } from '../render/report.js';
import { unlockPanel } from '../features/paywall.js';
import { createCheckout, unlockWith } from '../features/payments.js';
import { getCredits, getPass, setPass } from '../features/credits.js';
import { SAMPLE_REPORT } from '../data/sample-report.js';
import { getExample } from '../data/examples.js';

const root = $('#report-root');
const params = new URLSearchParams(location.search);
const UNSAVED_KEY = 'bm_unsaved_report';

function loadRecord() {
  if (params.has('sample')) return SAMPLE_REPORT;
  const id = params.get('id');
  if (id?.startsWith('example-')) return getExample(id);
  if (id === 'unsaved') {
    try { return { id: 'unsaved', ...JSON.parse(sessionStorage.getItem(UNSAVED_KEY)) }; } catch { return null; }
  }
  return id ? getReport(id) : null;
}

function notFound() {
  document.title = 'Report not found | BrandMind';
  root.removeAttribute('aria-busy');
  mount(root, h('div', { class: 'empty report-missing' },
    h('div', { class: 'empty__icon' }, icon('file')),
    h('h1', { class: 'h3' }, 'We couldn’t find that report'),
    h('p', null, 'Reports are saved in the browser where the scan ran. It may have been deleted, or it was saved on a different device.'),
    h('div', { class: 'empty__actions' },
      h('a', { class: 'btn btn-primary', href: '/#scan' }, 'Run a new scan'),
      h('a', { class: 'btn btn-secondary', href: '/reports.html' }, 'View saved reports'))));
}

// ---- Tabs and in-page links ----------------------------------------------------
// The URL hash names the open tab (#summary, #says, #fix, #scoring) or a section
// inside one (#score, #plan, #raw...). Picking a tab or following an in-page
// link pushes a history entry, so Back returns to where the reader was.
let tabs = null;

const headerOffset = () => (document.querySelector('.site-header')?.offsetHeight ?? 0);

/** Open the tab that holds `id` and bring it (or the section) into view. */
function go(id, { push = true, focus = false, instant = false } = {}) {
  if (!tabs) return false;
  const target = id && document.getElementById(id);
  const tabId = tabs.ids.includes(id) ? id : target && tabs.tabOf(target);
  if (!tabId) return false;

  const changed = tabs.current !== tabId;
  tabs.select(tabId, { focusTab: focus });
  if (push && location.hash !== `#${id}`) history.pushState(null, '', `#${id}`);

  const behavior = instant || prefersReducedMotion() ? 'auto' : 'smooth';
  if (tabs.ids.includes(id)) {
    // A whole tab: start reading at its top if the reader had scrolled past it.
    // Measured from the panel, because the sticky tab bar reports where it is
    // stuck, not where it sits in the page.
    const bar = $('.tabs-bar', root);
    const panelTop = tabs.panelOf(tabId).getBoundingClientRect().top + scrollY;
    const top = Math.max(0, panelTop - headerOffset() - bar.offsetHeight - 24);
    if (changed && scrollY > top) scrollTo({ top, behavior });
  } else {
    target.scrollIntoView({ behavior, block: 'start' });
  }
  return true;
}

root.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (!link || link.closest('[role="tablist"]') || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (go(decodeURIComponent(link.hash.slice(1)))) e.preventDefault();
});

window.addEventListener('popstate', () => {
  go(location.hash.slice(1) || 'summary', { push: false, instant: true });
});

/** A report is locked when the server sent only its free half and it hasn't been paid for. */
const isLocked = (record) => Boolean(record.data?.locked) && !record.sample;

/** Save changes to this report, wherever it lives. */
function saveRecord(record, patch) {
  Object.assign(record, patch);
  if (record.id === 'unsaved') {
    try { sessionStorage.setItem(UNSAVED_KEY, JSON.stringify(record)); } catch { /* ignore */ }
  } else if (!record.sample) {
    updateReport(record.id, patch);
  }
}

// ---- Render -----------------------------------------------------------------
function render(record, { justUnlocked = false, status = null } = {}) {
  const locked = isLocked(record);
  const brand = displayBrand(record.brand);
  const score = clampScore(record.data?.visibility_score);

  document.title = record.sample
    ? `Example report: ${brand} | BrandMind`
    : `${brand}: ${score}/100 AI visibility | BrandMind`;
  const navKey = record.sample && !record.example ? 'sample' : 'saved';
  $(`.site-nav [data-nav="${navKey}"]`)?.setAttribute('aria-current', 'page');

  const actions = h('div', { class: 'report-actions' },
    locked
      ? h('a', { class: 'btn btn-primary', href: '#unlock' }, icon('lock'), 'Unlock full report')
      : h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => window.print() }, icon('download'), 'Download PDF'),
    h('a', { class: `btn ${locked ? 'btn-secondary' : 'btn-primary'}`, href: '/#scan' }, icon('search'), 'New scan'));

  const paywall = locked ? unlockPanel({
    brand,
    inside: record.data.premium_summary,
    credits: getCredits(),
    onPay: (plan) => pay(record, plan),
    onUseCredit: () => finishUnlock(record, getPass()?.sessionId, { credit: true }),
  }) : null;

  const built = buildReport(record, {
    locked,
    justUnlocked,
    status,
    actions,
    paywall,
    onUnlock: () => go('unlock'),
    onPrint: () => window.print(),
    onSelectTab: (id) => go(id, { focus: true }),
    onCompetitor: (name) => {
      setPendingScan({ brand: name, industry: record.industry, autostart: true });
      location.assign('/#scan');
    },
  });

  root.removeAttribute('aria-busy');
  tabs = built.tabs;
  mount(root, built.header, built.body);
  tabs.select(tabs.ids[0]);

  const num = $('.summary .score-big__num', root);
  if (num) countUp(num, num.dataset.count);
}

// ---- Payments -------------------------------------------------------------------
/** Off to Stripe. The session id is saved first, so a visitor who pays but never makes it back is still unlocked next time. */
async function pay(record, plan) {
  const { url, sessionId } = await createCheckout(record, plan);
  if (sessionId) saveRecord(record, { checkout_session: sessionId });
  location.assign(url);
  await new Promise(() => {}); // keep the button busy while the browser leaves
}

/** Ask the server to release the full report for a payment or a bundle credit. Throws on failure. */
async function finishUnlock(record, sessionId, { credit = false } = {}) {
  if (!sessionId) throw new Error('No payment was found for this report.');
  const { data, credits } = await unlockWith(record, sessionId);
  if (credits !== undefined) setPass(sessionId, credits);
  saveRecord(record, { data, unlocked: true, checkout_session: null });
  render(record, { justUnlocked: credit ? 'credit' : 'paid' });
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  toast(credits === undefined ? 'Report unlocked'
    : credits > 0 ? `Report unlocked. ${credits} bundle ${credits === 1 ? 'credit' : 'credits'} left.`
      : 'Report unlocked. That was the last credit in your bundle.');
}

function paymentStatus(kind, title, message, retry) {
  return h('div', { class: `callout ${kind === 'error' ? 'callout--danger' : 'callout--info'} pay-status`, role: kind === 'error' ? 'alert' : 'status' },
    kind === 'error' ? icon('alert') : h('span', { class: 'status is-active', 'aria-hidden': 'true' }),
    h('div', null,
      h('strong', null, title),
      message && h('p', null, message),
      retry && h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: retry }, icon('refresh'), 'Try again')));
}

/**
 * Coming back from Stripe (or reopening a report whose payment never got
 * confirmed): ask the server, which asks Stripe. Silent checks show nothing
 * unless they unlock the report.
 */
async function confirmPayment(record, sessionId, { silent = false } = {}) {
  if (!silent) render(record, { status: paymentStatus('busy', 'Confirming your payment with Stripe…', null) });
  try {
    await finishUnlock(record, sessionId);
  } catch (err) {
    if (err?.code === 'not_paid') saveRecord(record, { checkout_session: null });
    if (silent) return;
    render(record, {
      status: paymentStatus('error', "We couldn't unlock this report yet", err?.message,
        err?.code === 'not_paid' ? null : () => confirmPayment(record, sessionId)),
    });
  }
}

// ---- PDF: print every section, including collapsed raw answers ---------------
let closedDetails = [];
window.addEventListener('beforeprint', () => {
  closedDetails = $$('details:not([open])', root);
  closedDetails.forEach((d) => { d.open = true; });
});
window.addEventListener('afterprint', () => {
  closedDetails.forEach((d) => { d.open = false; });
  closedDetails = [];
});

// ---- Boot ----------------------------------------------------------------------
const record = loadRecord();
// Stripe's return parameters are read once, then taken out of the address bar.
const returnedSession = params.get('session_id');
const cancelled = params.get('checkout') === 'cancelled';
if (returnedSession || cancelled) {
  params.delete('session_id');
  params.delete('checkout');
  history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
}

if (!record || !record.data) {
  notFound();
} else {
  render(record);
  if (location.hash) go(decodeURIComponent(location.hash.slice(1)), { push: false, instant: true });
  if (isLocked(record)) {
    if (returnedSession) {
      confirmPayment(record, returnedSession);
    } else {
      if (record.checkout_session) confirmPayment(record, record.checkout_session, { silent: true });
      if (cancelled) {
        go('unlock', { push: false });
        toast("Payment cancelled. You haven't been charged.");
      }
    }
  }
}
