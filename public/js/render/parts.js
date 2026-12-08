// Reusable data-display pieces used by the report, the landing preview and
// the saved-reports list.

import { h } from '../lib/dom.js';
import { TIERS, clampScore, tierFor, normalizeSentiment } from '../lib/format.js';

const ASCENDING_TIERS = [...TIERS].reverse(); // unknown -> excellent

/** Segmented 0-100 bar split into the five tiers, with score + potential markers. */
export function scoreScale(score, potential = null, { labels = true } = {}) {
  const s = clampScore(score);
  const tier = tierFor(s);
  const segments = ASCENDING_TIERS.map((t, i) => {
    const lo = i * 20;
    const hi = lo + 20;
    if (s >= hi) return h('span', { class: 'score-scale__seg is-filled' });
    if (s > lo) return h('span', { class: 'score-scale__seg is-partial', style: { '--fill': `${((s - lo) / 20) * 100}%` } });
    return h('span', { class: 'score-scale__seg' });
  });

  const p = potential == null ? null : clampScore(potential);
  const label = `Score ${s} out of 100, ${tier.label}.` + (p != null && p > s ? ` Realistic potential ${p}.` : '');

  return h('div', { class: 'score-scale', 'data-tier': tier.key, role: 'img', 'aria-label': label },
    h('div', { class: 'score-scale__track' }, segments),
    p != null && p > s && h('span', { class: 'score-scale__potential', style: { left: `${p}%` }, title: `Potential ${p}` }),
    h('span', { class: 'score-scale__marker', style: { left: `${s}%` } }),
    labels && h('div', { class: 'score-scale__labels', 'aria-hidden': 'true' }, ASCENDING_TIERS.map((t) => h('span', null, t.label))),
  );
}

/** Stacked positive / neutral / negative bar. */
export function sentimentBar(sentiment) {
  const s = normalizeSentiment(sentiment);
  return h('div', {
    class: 'sentiment-bar',
    role: 'img',
    'aria-label': `Sentiment: ${s.positive}% positive, ${s.neutral}% neutral, ${s.negative}% negative`,
  },
  s.positive > 0 && h('span', { class: 'pos', style: { 'flex-basis': `${s.positive}%` } }),
  s.neutral > 0 && h('span', { class: 'neu', style: { 'flex-basis': `${s.neutral}%` } }),
  s.negative > 0 && h('span', { class: 'neg', style: { 'flex-basis': `${s.negative}%` } }));
}

export function sentimentLegend(sentiment) {
  const s = normalizeSentiment(sentiment);
  const item = (label, value, color) => h('span', { class: 'legend__item' },
    h('span', { class: 'legend__swatch', style: { background: color } }),
    label, h('span', { class: 'legend__value' }, `${value}%`));
  return h('div', { class: 'legend', 'aria-hidden': 'true' },
    item('Positive', s.positive, 'var(--positive)'),
    item('Neutral', s.neutral, 'var(--neutral)'),
    item('Negative', s.negative, 'var(--negative)'));
}

/** Coloured dot + label, e.g. "● Sometimes visible". */
export function statusLabel(text, tierKey) {
  return h('span', { class: 'status-label', 'data-tier': tierKey }, h('span', { class: 'dot' }), text);
}
