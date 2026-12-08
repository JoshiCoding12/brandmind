import './common.js';
import { $, $$, h, mount, countUp, toast } from '../lib/dom.js';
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

// ---- Section navigation with scroll-spy ---------------------------------------
// Wide screens get a sticky sidebar; phones and tablets get a sticky bar of
// section chips under the header (only one of the two is visible at a time).
let spy;
function buildNav(sections) {
  const link = (s) => h('a', { href: `#${s.id}`, dataset: { target: s.id } }, s.dataset.nav);
  const tocLinks = sections.map(link);
  const chipLinks = sections.map(link);

  const toc = h('nav', { class: 'report-toc', 'aria-label': 'Report sections' },
    h('p', { class: 'report-toc__label' }, 'On this page'),
    h('ul', { role: 'list' }, tocLinks.map((a) => h('li', null, a))));
  const chipList = h('ul', { class: 'report-chips__list', role: 'list' }, chipLinks.map((a) => h('li', null, a)));
  const chips = h('nav', { class: 'report-chips', 'aria-label': 'Jump to a section' }, chipList);

  spy?.disconnect();
  spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id;
      [...tocLinks, ...chipLinks].forEach((a) => a.classList.toggle('is-active', a.dataset.target === id));
      // Keep the active chip in view without moving the page.
      const chip = chipLinks.find((a) => a.dataset.target === id);
      if (chip && chips.offsetParent) {
        chipList.scrollTo({ left: chip.offsetLeft - chipList.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
      }
    });
  }, { rootMargin: '-25% 0px -65% 0px' });
  sections.forEach((s) => spy.observe(s));
  [tocLinks[0], chipLinks[0]].forEach((a) => a?.classList.add('is-active'));
  return { toc, chips };
}

// ---- Render -----------------------------------------------------------------
function render(record, { justUnlocked = false } = {}) {
  const locked = FLAGS.payments && !record.sample && !record.unlocked;
  const brand = displayBrand(record.brand);
  const score = clampScore(record.data?.visibility_score);

  document.title = record.sample
    ? `${record.example ? 'Example' : 'Sample'} report: ${brand} | BrandMind`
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

  const { header, body, sections } = buildReport(record, {
    locked,
    justUnlocked,
    actions,
    paywall,
    onUnlock: () => $('#unlock')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    onPrint: () => window.print(),
    onCompetitor: (name) => {
      setPendingScan({ brand: name, industry: record.industry, autostart: true });
      location.assign('/#scan');
    },
  });

  root.removeAttribute('aria-busy');
  const { toc, chips } = buildNav(sections);
  mount(root,
    header,
    chips,
    h('div', { class: 'report-layout' }, toc, body));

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
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
