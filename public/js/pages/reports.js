// Saved reports: every finished scan, stored in this browser, plus removable
// example reports so a first-time visitor sees how the library works. A row
// opens its report in one click; the Preview button beside it expands a quick
// look (score, sentiment, quote) without leaving the page.

import './common.js';
import { $, $$, h, mount, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { FLAGS } from '../config.js';
import {
  displayBrand, clampScore, tierFor, visibilityStatus, normalizeSentiment, timeAgo, formatDate,
} from '../lib/format.js';
import { listReports, deleteReport, restoreReport } from '../lib/storage.js';
import {
  visibleExamples, hideExample, showExample, showAllExamples, EXAMPLES,
} from '../data/examples.js';
import { sentimentBar, sentimentLegend, statusLabel } from '../render/parts.js';

const ownList = $('#saved-list');
const ownSection = $('#own-section');
const exampleList = $('#examples-list');
const startHere = $('#saved-empty');
const count = $('#saved-count');
const hideAll = $('#examples-hide-all');
const restore = $('#examples-restore');

const stat = (label, value) => h('div', { class: 'saved__stat' }, h('dt', null, label), h('dd', null, value));

/** Only one preview open at a time, like an accordion. */
function setPreview(toggle, open) {
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));
  toggle.setAttribute('aria-expanded', String(open));
  panel.hidden = !open;
  toggle.closest('.saved').classList.toggle('is-open', open);
}
function togglePreview(toggle) {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  if (open) $$('.saved__toggle[aria-expanded="true"]').forEach((t) => setPreview(t, false));
  setPreview(toggle, open);
}

function row(r) {
  const d = r.data ?? {};
  const brand = displayBrand(r.brand);
  const score = clampScore(r.score ?? d.visibility_score);
  const tier = tierFor(score);
  const vis = visibilityStatus(d.category_visibility);
  const sent = normalizeSentiment(d.sentiment);
  const quote = d.best_quote || d.one_line_summary || '';
  const assoc = d.top_association ? String(d.top_association) : '';
  const locked = FLAGS.payments && !r.unlocked;
  const href = `/report.html?id=${encodeURIComponent(r.id)}`;
  const panelId = `preview-${r.id}`;

  return h('li', { class: `saved${r.example ? ' saved--example' : ''}`, dataset: { id: r.id } },
    h('div', { class: 'saved__row' },
      h('a', { class: 'saved__open', href, 'aria-label': `Open the ${brand} report, score ${score} out of 100, ${tier.label}` },
        h('span', { class: 'saved__score mono', 'data-tier': tier.key, 'aria-hidden': 'true' }, String(score)),
        h('span', { class: 'saved__id' },
          h('span', { class: 'saved__brand' }, brand),
          h('span', { class: 'saved__meta' },
            r.industry || 'General business', ' · ',
            r.example
              ? h('span', { class: 'saved__example' }, 'Fictional example')
              : h('time', { datetime: new Date(r.ts).toISOString(), title: formatDate(r.ts) }, timeAgo(r.ts)))),
        h('span', { class: 'saved__assoc' },
          assoc && h('span', { class: 'saved__assoc-label' }, 'Top association'),
          assoc),
        h('span', { class: 'badge saved__tier', 'data-tier': tier.key }, tier.label),
        h('span', { class: 'saved__go', 'aria-hidden': 'true' }, icon('arrowRight'))),
      h('button', {
        class: 'saved__toggle',
        type: 'button',
        'aria-expanded': 'false',
        'aria-controls': panelId,
        'aria-label': `Preview ${brand}`,
        onclick: (e) => togglePreview(e.currentTarget),
      }, h('span', { class: 'saved__toggle-text' }, 'Preview'), icon('chevronDown'))),

    h('div', { class: 'saved__panel', id: panelId, hidden: true },
      h('dl', { class: 'saved__stats' },
        stat('AI score', h('span', { class: 'mono' }, `${score}/100`)),
        stat('Sentiment', h('span', null, h('span', { class: 'mono' }, `${sent.positive}%`), ' positive')),
        stat('Category visibility', statusLabel(vis.label, vis.tier))),
      h('div', { class: 'saved__sentiment' }, sentimentBar(d.sentiment), sentimentLegend(d.sentiment)),
      quote && h('blockquote', { class: 'saved__quote' }, h('p', null, String(quote))),
      h('div', { class: 'saved__actions' },
        h('a', { class: 'btn btn-primary', href },
          icon(locked ? 'lock' : 'file'), locked ? 'Open report' : 'Open full report'),
        h('button', {
          class: 'btn btn-ghost saved__delete',
          type: 'button',
          'aria-label': r.example ? `Remove the ${brand} example` : `Delete the ${brand} report`,
          onclick: () => (r.example ? removeExample(r.id, brand) : remove(r.id, brand)),
        }, icon(r.example ? 'x' : 'trash'), r.example ? 'Remove example' : 'Delete'))));
}

function render() {
  const reports = listReports();
  const examples = visibleExamples();

  ownSection.hidden = reports.length === 0;
  count.textContent = reports.length === 1 ? '1 report' : `${reports.length} reports`;
  mount(ownList, reports.map(row));
  startHere.hidden = reports.length > 0;

  mount(exampleList, examples.map(row));
  hideAll.hidden = examples.length === 0;
  restore.hidden = examples.length === EXAMPLES.length;
  restore.firstChild.textContent = examples.length === 0
    ? 'Example reports are hidden. '
    : `${EXAMPLES.length - examples.length} of ${EXAMPLES.length} examples removed. `;
  return reports;
}

/** After a row disappears, keep keyboard focus somewhere sensible. */
function refocus(listEl, before) {
  const rows = $$('.saved__open', listEl);
  (rows[Math.min(before, rows.length - 1)] ?? $('.saved__open') ?? $('#saved-title'))?.focus();
}

const indexIn = (listEl, id) => $$('.saved', listEl).findIndex((li) => li.dataset.id === id);
const focusRow = (id) => $(`.saved[data-id="${CSS.escape(id)}"] .saved__open`)?.focus();

function remove(id, brand) {
  const before = indexIn(ownList, id);
  const removed = deleteReport(id);
  render();
  refocus(ownList, before);
  if (removed) {
    toast(`Deleted the ${brand} report`, {
      action: { label: 'Undo', onClick: () => { restoreReport(removed); render(); focusRow(id); } },
    });
  }
}

function removeExample(id, brand) {
  const before = indexIn(exampleList, id);
  hideExample(id);
  render();
  refocus(exampleList, before);
  toast(`Removed the ${brand} example`, {
    action: { label: 'Undo', onClick: () => { showExample(id); render(); focusRow(id); } },
  });
}

hideAll.addEventListener('click', () => {
  const hidden = visibleExamples().map((e) => e.id);
  hidden.forEach(hideExample);
  render();
  $('#examples-show').focus();
  toast('Removed the example reports', {
    action: { label: 'Undo', onClick: () => { hidden.forEach(showExample); render(); } },
  });
});

$('#examples-show').addEventListener('click', () => {
  showAllExamples();
  render();
  $('.saved__open', exampleList)?.focus();
});

render();

// Another tab saved or deleted a report: stay in sync.
window.addEventListener('storage', (e) => {
  if (e.key === null || e.key.startsWith('bm_reports') || e.key === 'bm_hidden_examples') render();
});
