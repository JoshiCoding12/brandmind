import './common.js';
import { $, $$, h, mount, countUp, toast, prefersReducedMotion } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { FLAGS } from '../config.js';
import { displayBrand, clampScore } from '../lib/format.js';
import { getReport, updateReport, setPendingScan } from '../lib/storage.js';
import { buildReport } from '../render/report.js';
import { unlockPanel } from '../features/paywall.js';
import { getCredits, addCredits, consumeCredit, takePendingUnlock } from '../features/credits.js';
import { SAMPLE_REPORT } from '../data/sample-report.js';
import { getExample } from '../data/examples.js';
import { PRICING } from '../config.js';

const root = $('#report-root');
const params = new URLSearchParams(location.search);

function loadRecord() {
  if (params.has('sample')) return SAMPLE_REPORT;
  const id = params.get('id');
  if (id?.startsWith('example-')) return getExample(id);
  if (id === 'unsaved') {
    try { return { id: 'unsaved', ...JSON.parse(sessionStorage.getItem('bm_unsaved_report')) }; } catch { return null; }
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

// ---- Render -----------------------------------------------------------------
function render(record, { justUnlocked = false } = {}) {
  const locked = FLAGS.payments && !record.sample && !record.unlocked;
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
    industry: record.industry,
    credits: getCredits(),
    // TESTING MODE: unlock directly. Swap for Stripe Payment Links when going live.
    onPay: () => unlock(record),
    onUseCredit: () => { if (consumeCredit()) unlock(record); },
    onBundle: () => { addCredits(PRICING.bundleCredits); if (consumeCredit()) unlock(record); },
  }) : null;

  const built = buildReport(record, {
    locked,
    justUnlocked,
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

function unlock(record) {
  record.unlocked = true;
  if (record.id && record.id !== 'unsaved') updateReport(record.id, { unlocked: true });
  render(record, { justUnlocked: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  toast('Report unlocked');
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
if (!record || !record.data) {
  notFound();
} else {
  render(record);
  if (FLAGS.payments && !record.unlocked && takePendingUnlock()) unlock(record);
  if (location.hash) go(decodeURIComponent(location.hash.slice(1)), { push: false, instant: true });
}
