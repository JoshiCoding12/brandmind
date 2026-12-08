// Saved reports: one list. The visitor's own scans come first, newest first,
// then the fictional examples, each marked "Fictional example". Every row
// opens its report in one click, has a Preview button for a quick look, and
// an X on the right that deletes it after an "Are you sure?" dialog.

import './common.js';
import { $, $$, h, mount, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import {
  displayBrand, clampScore, tierFor, visibilityStatus, normalizeSentiment, timeAgo, formatDate,
} from '../lib/format.js';
import { listReports, deleteReport, restoreReport } from '../lib/storage.js';
import {
  visibleExamples, hideExample, showExample, showAllExamples, EXAMPLES,
} from '../data/examples.js';
import { sentimentBar, sentimentLegend, statusLabel } from '../render/parts.js';

const list = $('#saved-list');
const startHere = $('#saved-empty');
const count = $('#saved-count');
const examplesLine = $('#saved-examples');
const examplesText = $('#saved-examples-text');
const examplesToggle = $('#examples-toggle');

const stat = (label, value) => h('div', { class: 'saved__stat' }, h('dt', null, label), h('dd', null, value));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---- "Are you sure?" ------------------------------------------------------------
const dialog = $('#confirm');
const confirmText = $('#confirm-text');
const confirmOk = $('#confirm-ok');
let onConfirm = null;
let returnFocus = null;

function ask({ text, action }, run, from) {
  confirmText.textContent = text;
  confirmOk.textContent = action;
  onConfirm = run;
  returnFocus = from;
  dialog.showModal();
  $('#confirm-cancel').focus(); // the safe choice is the default
}

function closeDialog(confirmed) {
  const run = onConfirm;
  onConfirm = null;
  dialog.close();
  if (confirmed && run) run();
  else returnFocus?.focus();
}

confirmOk.addEventListener('click', () => closeDialog(true));
$('#confirm-cancel').addEventListener('click', () => closeDialog(false));
dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(false); }); // Escape
dialog.addEventListener('click', (e) => { if (e.target === dialog) closeDialog(false); }); // backdrop

// ---- Preview: only one open at a time --------------------------------------------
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

// ---- Rows ---------------------------------------------------------------------------
function row(r) {
  const d = r.data ?? {};
  const brand = displayBrand(r.brand);
  const score = clampScore(r.score ?? d.visibility_score);
  const tier = tierFor(score);
  const vis = visibilityStatus(d.category_visibility);
  const quote = d.best_quote || d.one_line_summary || '';
  const assoc = d.top_association ? String(d.top_association) : '';
  const locked = Boolean(d.locked) && !r.sample;
  const href = `/report.html?id=${encodeURIComponent(r.id)}`;
  const panelId = `preview-${r.id}`;

  const meta = [
    r.industry || 'General business',
    r.example
      ? h('span', { class: 'saved__example' }, 'Fictional example')
      : h('time', { datetime: new Date(r.ts).toISOString(), title: formatDate(r.ts) }, timeAgo(r.ts)),
    locked && h('span', { class: 'saved__locked' }, icon('lock'), 'Free version'),
  ].filter(Boolean).flatMap((part, i) => (i ? [' · ', part] : [part]));

  return h('li', { class: `saved${r.example ? ' saved--example' : ''}`, dataset: { id: r.id } },
    h('div', { class: 'saved__row' },
      h('a', { class: 'saved__open', href, 'aria-label': `Open the ${brand} report${r.example ? ', a fictional example' : ''}, score ${score} out of 100, ${tier.label}` },
        h('span', { class: 'saved__score mono', 'data-tier': tier.key, 'aria-hidden': 'true' }, String(score)),
        h('span', { class: 'saved__id' },
          h('span', { class: 'saved__brand' }, brand),
          h('span', { class: 'saved__meta' }, meta)),
        h('span', { class: 'saved__assoc' },
          assoc && h('span', { class: 'saved__assoc-label' }, 'Top association'),
          assoc),
        h('span', { class: 'badge saved__tier', 'data-tier': tier.key }, tier.label)),
      h('button', {
        class: 'saved__toggle',
        type: 'button',
        'aria-expanded': 'false',
        'aria-controls': panelId,
        'aria-label': `Preview ${brand}`,
        onclick: (e) => togglePreview(e.currentTarget),
      }, h('span', { class: 'saved__toggle-text' }, 'Preview'), icon('chevronDown')),
      h('button', {
        class: 'saved__delete',
        type: 'button',
        'aria-label': r.example ? `Remove the ${brand} example` : `Delete the ${brand} report`,
        title: r.example ? 'Remove example' : 'Delete report',
        onclick: (e) => confirmRemove(r, brand, e.currentTarget),
      }, icon('x'))),

    h('div', { class: 'saved__panel', id: panelId, hidden: true },
      h('dl', { class: 'saved__stats' },
        stat('AI score', h('span', { class: 'mono' }, `${score}/100`)),
        stat('Sentiment', h('span', null, h('span', { class: 'mono' }, `${normalizeSentiment(d.sentiment).positive}%`), ' positive')),
        stat('Category visibility', statusLabel(vis.label, vis.tier))),
      h('div', { class: 'saved__sentiment' }, sentimentBar(d.sentiment), sentimentLegend(d.sentiment)),
      quote && h('blockquote', { class: 'saved__quote' }, h('p', null, String(quote))),
      h('div', { class: 'saved__actions' },
        h('a', { class: 'btn btn-primary', href }, icon('file'), locked ? 'Open report' : 'Open full report'))));
}

function render() {
  const reports = listReports();
  const examples = visibleExamples();
  const hidden = EXAMPLES.length - examples.length;

  mount(list, [...reports, ...examples].map(row));
  startHere.hidden = reports.length > 0;
  count.textContent = [
    reports.length > 0 && plural(reports.length, 'report', 'reports'),
    examples.length > 0 && plural(examples.length, 'example', 'examples'),
  ].filter(Boolean).join(' · ');

  examplesLine.hidden = EXAMPLES.length === 0;
  examplesText.textContent = hidden > 0 ? `${plural(hidden, 'fictional example is', 'fictional examples are')} hidden.` : '';
  examplesToggle.textContent = hidden > 0 ? 'Show them again' : 'Hide the fictional examples';
}

/** After a row disappears, keep keyboard focus somewhere sensible. */
function refocus(index) {
  const rows = $$('.saved__open', list);
  (rows[Math.min(index, rows.length - 1)] ?? $('#saved-title'))?.focus();
}
const indexOf = (id) => $$('.saved', list).findIndex((li) => li.dataset.id === id);
const focusRow = (id) => $(`.saved[data-id="${CSS.escape(id)}"] .saved__open`)?.focus();

function confirmRemove(r, brand, button) {
  if (r.example) {
    ask({
      text: `This removes the fictional ${brand} example from your list. You can show it again at the bottom of the list.`,
      action: 'Remove',
    }, () => {
      const before = indexOf(r.id);
      hideExample(r.id);
      render();
      refocus(before);
      toast(`Removed the ${brand} example`, { action: { label: 'Undo', onClick: () => { showExample(r.id); render(); focusRow(r.id); } } });
    }, button);
    return;
  }
  const paid = !r.data?.locked && r.data?.report_id;
  ask({
    text: `This deletes the ${brand} report from this browser.${paid ? ' It is a full report you paid for, and it can only be opened from this browser.' : ''}`,
    action: 'Delete',
  }, () => {
    const before = indexOf(r.id);
    const removed = deleteReport(r.id);
    render();
    refocus(before);
    if (removed) {
      toast(`Deleted the ${brand} report`, { action: { label: 'Undo', onClick: () => { restoreReport(removed); render(); focusRow(r.id); } } });
    }
  }, button);
}

examplesToggle.addEventListener('click', () => {
  if (visibleExamples().length < EXAMPLES.length) {
    showAllExamples();
    render();
    return;
  }
  ask({ text: 'This hides all the fictional example reports. You can show them again here at any time.', action: 'Hide examples' }, () => {
    EXAMPLES.forEach((e) => hideExample(e.id));
    render();
    examplesToggle.focus();
  }, examplesToggle);
});

render();

// Another tab saved or deleted a report: stay in sync.
window.addEventListener('storage', (e) => {
  if (e.key === null || e.key.startsWith('bm_reports') || e.key === 'bm_hidden_examples') render();
});
