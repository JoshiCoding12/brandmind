// Compact report card for the landing page hero, rendered from the sample data
// with the same building blocks as the full report.

import { h } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { clampScore, tierFor, visibilityStatus, confusionName } from '../lib/format.js';
import { scoreScale, sentimentBar, sentimentLegend, statusLabel } from './parts.js';

export function buildPreview(record) {
  const d = record.data;
  const score = clampScore(d.visibility_score);
  const tier = tierFor(score);
  const vis = visibilityStatus(d.category_visibility);
  const conf = confusionName(d.brand_confusion);
  const firstTip = d.improvement_tips?.[0];

  return h('article', { class: 'preview card', 'aria-label': `Example report for ${record.brand}` },
    h('header', { class: 'preview__head' },
      h('div', null,
        h('p', { class: 'preview__brand' }, record.brand),
        h('p', { class: 'preview__meta' }, `${record.industry} · Fictional brand`)),
      h('span', { class: 'badge badge--accent' }, icon('file'), 'Example report')),

    h('div', { class: 'preview__score', 'data-tier': tier.key },
      h('div', { class: 'preview__score-row' },
        h('p', { class: 'score-big score-big--md' },
          h('span', { class: 'score-big__num mono' }, String(score)),
          h('span', { class: 'score-big__of mono' }, '/100')),
        h('div', { class: 'preview__score-text' },
          h('p', { class: 'preview__label' }, 'AI visibility score'),
          h('span', { class: 'badge', 'data-tier': tier.key }, tier.label))),
      scoreScale(score, d.potential_score, { labels: false })),

    h('div', { class: 'preview__block' },
      h('p', { class: 'preview__label' }, 'How AI introduces this brand'),
      h('p', { class: 'preview__quote' }, d.cold_intro)),

    h('div', { class: 'preview__block' },
      h('p', { class: 'preview__label' }, 'Sentiment'),
      sentimentBar(d.sentiment),
      sentimentLegend(d.sentiment)),

    h('dl', { class: 'preview__facts' },
      h('div', null, h('dt', null, 'Category visibility'), h('dd', null, statusLabel(vis.label, vis.tier))),
      h('div', null, h('dt', null, 'Competitor confusion'), h('dd', null, conf ? statusLabel('1 brand', 'fair') : statusLabel('None', 'excellent')))),

    firstTip && h('div', { class: 'preview__fix' },
      h('span', { class: 'preview__fix-num mono' }, '01'),
      h('div', null,
        h('p', { class: 'preview__label' }, 'Top fix'),
        h('p', { class: 'preview__fix-title' }, firstTip.title))),

    h('a', { class: 'preview__link', href: '/report.html?sample=1' },
      'Open the full example report', icon('arrowRight')));
}
