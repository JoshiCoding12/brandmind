// Saved reports: every finished scan, stored in this browser. Each row expands
// into a quick preview (score, sentiment, quote) before opening the full report.

import './common.js';
import { $, $$, h, mount, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { FLAGS } from '../config.js';
import {
  displayBrand, clampScore, tierFor, visibilityStatus, normalizeSentiment, timeAgo, formatDate,
} from '../lib/format.js';
import { listReports, deleteReport, restoreReport } from '../lib/storage.js';
import { sentimentBar, sentimentLegend, statusLabel } from '../render/parts.js';

const list = $('#saved-list');
const empty = $('#saved-empty');
const count = $('#saved-count');
const note = $('#saved-note');

const stat = (label, value) => h('div', { class: 'saved__stat' }, h('dt', null, label), h('dd', null, value));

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

  return h('li', { class: 'saved', dataset: { id: r.id } },
    h('details', { class: 'saved__details', name: 'saved-report' },
      h('summary', { class: 'saved__row' },
        h('span', { class: 'saved__score mono', 'data-tier': tier.key, 'aria-label': `Score ${score} out of 100` }, String(score)),
        h('span', { class: 'saved__id' },
          h('span', { class: 'saved__brand' }, brand),
          h('span', { class: 'saved__meta' },
            r.industry || 'General business', ' · ',
            h('time', { datetime: new Date(r.ts).toISOString(), title: formatDate(r.ts) }, timeAgo(r.ts)))),
        h('span', { class: 'saved__assoc' },
          assoc && h('span', { class: 'saved__assoc-label' }, 'Top association'),
          assoc),
        h('span', { class: 'badge saved__tier', 'data-tier': tier.key }, tier.label),
        h('span', { class: 'saved__chevron', 'aria-hidden': 'true' }, icon('chevronDown'))),

      h('div', { class: 'saved__panel' },
        h('dl', { class: 'saved__stats' },
          stat('AI score', h('span', { class: 'mono' }, `${score}/100`)),
          stat('Sentiment', h('span', null, h('span', { class: 'mono' }, `${sent.positive}%`), ' positive')),
          stat('Category visibility', statusLabel(vis.label, vis.tier))),
        h('div', { class: 'saved__sentiment' }, sentimentBar(d.sentiment), sentimentLegend(d.sentiment)),
        quote && h('blockquote', { class: 'saved__quote' }, h('p', null, String(quote))),
        h('div', { class: 'saved__actions' },
          h('a', { class: 'btn btn-primary', href: `/report.html?id=${encodeURIComponent(r.id)}` },
            icon(locked ? 'lock' : 'file'), locked ? 'Open report' : 'View full report'),
          h('button', {
            class: 'btn btn-ghost saved__delete',
            type: 'button',
            'aria-label': `Delete the ${brand} report`,
            onclick: () => remove(r.id, brand),
          }, icon('trash'), 'Delete')))));
}

function render() {
  const reports = listReports();
  count.textContent = reports.length === 1 ? '1 report' : `${reports.length} reports`;
  count.hidden = reports.length === 0;
  empty.hidden = reports.length > 0;
  note.hidden = reports.length === 0;
  mount(list, reports.map(row));
  return reports;
}

function remove(id, brand) {
  const before = $$('.saved', list).findIndex((li) => li.dataset.id === id);
  const removed = deleteReport(id);
  const reports = render();

  // Keep keyboard focus somewhere sensible after the row disappears.
  const summaries = $$('.saved__row', list);
  (summaries[Math.min(before, summaries.length - 1)] ?? $('.empty .btn', empty) ?? $('#saved-title'))?.focus();

  if (removed) {
    toast(`Deleted the ${brand} report`, {
      action: {
        label: 'Undo',
        onClick: () => {
          restoreReport(removed);
          render();
          $(`.saved[data-id="${CSS.escape(id)}"] .saved__row`, list)?.focus();
        },
      },
    });
  }
  return reports;
}

render();

// Another tab saved or deleted a report: stay in sync.
window.addEventListener('storage', (e) => { if (e.key === null || e.key.startsWith('bm_reports')) render(); });
