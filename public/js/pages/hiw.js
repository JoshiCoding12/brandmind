// How it works: a walkthrough of one example scan ("Acme Studio").
// The page reads fine without JS; this adds the question list (from the same
// source the real scan uses), the example score card, and one-time animations
// that play as each step scrolls into view.

import './common.js';
import { $, h, mount, countUp, observeReveal, prefersReducedMotion } from '../lib/dom.js';
import { buildQuestions, KIND_LABEL } from '../shared/questions.js';
import { tierFor } from '../lib/format.js';
import { scoreScale, sentimentBar, sentimentLegend } from '../render/parts.js';

const EXAMPLE = {
  brand: 'Acme Studio',
  industry: 'Design agency',
  score: 73,
  sentiment: { positive: 71, neutral: 22, negative: 7 },
  associations: ['creative', 'trusted', 'premium', 'boutique', 'strategic'],
};

// ---- Step 2: the eight questions -------------------------------------------------
mount($('#hiw-qlist'), buildQuestions(EXAMPLE.brand, EXAMPLE.industry).map((q, i) =>
  h('li', { class: 'hiw-q', style: { '--i': String(i) } },
    h('span', { class: 'hiw-q__num mono' }, String(i + 1).padStart(2, '0')),
    h('span', { class: 'hiw-q__label' }, q.label),
    h('span', { class: `badge${q.kind === 'search' ? ' badge--accent' : ''}` }, KIND_LABEL[q.kind]))));

// ---- Step 4: the example score card ---------------------------------------------
const tier = tierFor(EXAMPLE.score);
const scoreNum = h('span', { class: 'score-big__num mono' }, String(EXAMPLE.score));
mount($('#score-card'),
  h('div', { class: 'score-card__top', 'data-tier': tier.key },
    h('div', null,
      h('p', { class: 'score-card__label' }, 'AI visibility score'),
      h('p', { class: 'score-big score-big--md' }, scoreNum, h('span', { class: 'score-big__of mono' }, '/100'))),
    h('p', { class: 'score-card__grade' },
      h('span', { class: 'badge', 'data-tier': tier.key }, tier.label), 'Strong AI presence')),
  scoreScale(EXAMPLE.score),
  h('div', { class: 'score-card__section' },
    h('p', { class: 'score-card__label' }, 'Sentiment'),
    sentimentBar(EXAMPLE.sentiment),
    sentimentLegend(EXAMPLE.sentiment)),
  h('div', { class: 'score-card__section' },
    h('p', { class: 'score-card__label' }, 'Brand associations'),
    h('div', { class: 'tags' }, EXAMPLE.associations.map((a) => h('span', { class: 'tag' }, a)))));

// ---- One-time animations as steps come into view ---------------------------------
const typeTarget = $('#type-target');
$('#stage-input')?.addEventListener('reveal', () => {
  if (prefersReducedMotion() || !typeTarget) return;
  const text = typeTarget.textContent;
  let n = 0;
  typeTarget.textContent = '';
  const timer = setInterval(() => {
    typeTarget.textContent = text.slice(0, ++n);
    if (n >= text.length) clearInterval(timer);
  }, 75);
}, { once: true });

$('#stage-score')?.addEventListener('reveal', () => countUp(scoreNum, EXAMPLE.score), { once: true });

observeReveal();
