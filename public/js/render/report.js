// Renders a report from a saved record ({ brand, industry, ts, data }).
// Used for real scans, saved reports and the example. All text goes in via
// text nodes, so AI output can never inject markup.
//
// A locked report (data.locked, payments on) holds only the free half: the
// server keeps the rest until Stripe confirms a payment, so the paid sections
// are shown as a list of what's inside, never as blurred real content.

import { h } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { createTabs } from '../lib/tabs.js';
import {
  displayBrand, clampScore, tierFor, visibilityStatus, confusionName,
  normalizeSentiment, uniqueSites, formatDate, pad2,
} from '../lib/format.js';
import { buildQuestions, KIND_LABEL } from '../shared/questions.js';
import { POTENTIAL_SHARE, scoreReport } from '../shared/score.js';
import { scoreScale, sentimentBar, sentimentLegend, statusLabel } from './parts.js';
import { priceLabel } from '../config.js';

const has = (v) => v != null && String(v).trim() !== '';
const text = (v, fallback = 'Not available for this scan.') => (has(v) ? String(v) : fallback);

function section({ id, title, intro, nav, premium = false }, ...children) {
  const el = h('section', { class: 'r-section', id, 'aria-labelledby': `${id}-title` },
    h('header', { class: 'r-section__head' },
      h('h2', { class: 'r-section__title', id: `${id}-title` }, title),
      intro && h('p', { class: 'r-section__intro' }, intro)),
    children);
  el.dataset.nav = nav ?? title;
  if (premium) el.dataset.premium = 'true';
  return el;
}

function fact(label, value) {
  return h('div', { class: 'fact' }, h('dt', null, label), h('dd', null, value));
}

// ---------------------------------------------------------------------------

function summary(record, { locked, explained }) {
  const d = record.data;
  const score = clampScore(d.visibility_score);
  const tier = tierFor(score);
  const potential = clampScore(d.potential_score);
  const showPotential = has(d.potential_score) && potential > score;
  const vis = visibilityStatus(d.category_visibility);
  const conf = confusionName(d.brand_confusion);
  const sent = normalizeSentiment(d.sentiment);

  return h('section', { class: 'summary card', id: 'overview', 'aria-labelledby': 'overview-title', dataset: { nav: 'Overview' } },
    h('h2', { class: 'visually-hidden', id: 'overview-title' }, 'Overview'),
    h('div', { class: 'summary__score', 'data-tier': tier.key },
      h('p', { class: 'summary__label' }, 'AI visibility score'),
      h('p', { class: 'score-big' },
        h('span', { class: 'score-big__num mono', 'data-count': String(score) }, String(score)),
        h('span', { class: 'score-big__of mono' }, '/100')),
      h('p', { class: 'summary__tier' },
        h('span', { class: 'badge', 'data-tier': tier.key }, tier.label),
        h('span', { class: 'muted' }, tier.blurb)),
      scoreScale(score, showPotential ? potential : null),
      showPotential && h('p', { class: 'summary__potential' },
        h('span', { class: 'potential-key', 'aria-hidden': 'true' }),
        'Realistic potential after the fixes: ',
        h('strong', { class: 'mono' }, `${potential}/100`)),
      explained && h('a', { class: 'link-arrow summary__how', href: '#score' }, 'How this score is calculated', icon('arrowRight'))),
    h('div', { class: 'summary__body' },
      h('p', { class: 'summary__headline' }, text(d.one_line_summary, 'Summary not available.')),
      h('dl', { class: 'facts' },
        fact('Top association', has(d.top_association) ? String(d.top_association) : 'None found'),
        fact('Category visibility', statusLabel(vis.label, vis.tier)),
        fact('Competitor confusion', conf
          ? statusLabel(locked ? '1 brand detected' : conf, 'fair')
          : statusLabel('None detected', 'excellent')),
        fact('Positive sentiment', h('span', { class: 'mono fact__num' }, `${sent.positive}%`)))));
}

// ---- Newcomer guidance ------------------------------------------------------

const firstTip = (d) => {
  const t = (d.improvement_tips || [])[0];
  if (!t) return null;
  const title = typeof t === 'object' ? t.title : String(t);
  return has(title) ? String(title).trim().replace(/[.!?]+$/, '') : null;
};

/**
 * Three plain-language takeaways picked from the report data with simple,
 * fixed rules (no extra AI call), each linking to the section that explains it.
 */
function atAGlance(record, { locked }) {
  const d = record.data;
  const sent = normalizeSentiment(d.sentiment);
  const vis = visibilityStatus(d.category_visibility);
  const conf = confusionName(d.brand_confusion);

  let strength;
  if (vis.key === 'yes') strength = ['AI recommends you when people ask about your category.', '#perception'];
  else if (sent.positive >= 50) strength = [`Most of what AI says about you is positive (${sent.positive}%).`, '#perception'];
  else if (!conf && !d.is_unknown) strength = ['AI identifies you correctly and does not confuse you with other brands.', '#confusion'];
  else strength = ['Your name is a clean slate: AI has nothing negative to repeat about you.', '#perception'];

  let risk;
  if (d.is_unknown) risk = ['AI has almost no information about you yet, so it cannot recommend you.', '#quote'];
  else if (conf) risk = [locked ? 'AI sometimes confuses you with another brand.' : `AI sometimes confuses you with ${conf}.`, '#confusion'];
  else if (vis.key === 'no') risk = ['AI does not mention you when people ask for businesses like yours.', '#perception'];
  else if (sent.negative >= 20) risk = [`A noticeable share of what AI says is negative (${sent.negative}%).`, '#perception'];
  else if (!locked && (d.competitors || []).length) risk = [`AI also names ${d.competitors.length === 1 ? 'a competitor' : `${d.competitors.length} competitors`} when people ask about your category.`, '#competitors'];
  else risk = ['AI\'s picture of you has gaps that competitors can fill first.', locked ? '#unlock' : '#associations'];

  const tip = firstTip(d);
  const move = tip
    ? [`Start with: ${tip}.`, '#plan']
    : ['Read the full analysis for what to change first.', '#analysis'];

  const item = (label, [line, href], tone) => h('li', { class: 'glance__item', 'data-tone': tone },
    h('p', { class: 'glance__label' }, label),
    h('p', { class: 'glance__text' }, line),
    h('a', { class: 'link-arrow glance__link', href }, 'See why', icon('arrowRight')));

  return h('section', { class: 'glance card', 'aria-labelledby': 'glance-title' },
    h('h2', { class: 'glance__title', id: 'glance-title' }, 'At a glance'),
    h('ul', { class: 'glance__list', role: 'list' },
      item('Working for you', strength, 'good'),
      item('Holding you back', risk, 'risk'),
      item('Your first move', move, 'move')));
}

/** Plain-English glossary for first-time readers (linked from the Summary tab). */
function readingGuide() {
  const term = (name, ...desc) => [h('dt', null, name), h('dd', null, ...desc)];
  return section({ id: 'guide', title: 'How to read this report',
    intro: 'Every term in this report, in plain English.' },
  h('div', { class: 'guide card' },
    h('dl', { class: 'guide__terms' },
      term('Visibility score', 'A 0 to 100 score added up from five signals with fixed points: how well AI knows you (25), whether it recommends you (25), positive tone (20), websites it can cite (10) and a clear, consistent identity (20). Unknown is 0 to 19, Weak 20 to 39, Fair 40 to 59, Good 60 to 79 and Excellent 80 and up.'),
      term('Potential', 'A realistic score you could reach by acting on the improvement plan: half of the missing points on every signal. The gap between the two is your opportunity.'),
      term('Sentiment', 'The tone of the AI answers about you: positive, neutral or negative. It always adds up to 100%.'),
      term('Category visibility', 'Whether AI names you when someone asks for a business like yours, without mentioning you by name.'),
      term('Competitor confusion', 'Whether AI mixes you up with a business that has a similar name.'),
      term('Question verdicts', 'Strong: the answer knows you and says specific, useful things. Partial: vague, generic or partly wrong. Missing: the answer does not know you.'),
      term('Impact and effort', 'Each fix is rated for how much it should change what AI says about you, and how long it takes: a quick win, a few days, or a bigger project.'),
      term('Web search and AI memory', 'Four questions let AI search the live web; four test only what AI already remembers, without searching. Question by question shows each answer word for word.'))));
}

function nextSteps(record, { onPrint }) {
  const d = record.data;
  const tip = firstTip(d);
  const step = (num, title, desc, action) => h('li', { class: 'next__step card' },
    h('span', { class: 'next__num mono', 'aria-hidden': 'true' }, pad2(num)),
    h('h3', { class: 'next__title' }, title),
    h('p', { class: 'next__desc' }, desc),
    action);

  const first = record.sample
    ? step(1, 'Scan your own brand', 'This is a fictional example. A scan of your business takes under a minute and is free.',
      h('a', { class: 'btn btn-primary btn-sm', href: '/#scan' }, icon('search'), 'Run a free scan'))
    : step(1, 'Make your first fix', tip ? `Start with "${tip}". It is the change most likely to move your score.` : 'The improvement plan lists the changes most likely to move your score, in order.',
      h('a', { class: 'btn btn-secondary btn-sm', href: '#plan' }, icon('listChecks'), 'Open the plan'));

  return section({ id: 'next', title: 'What to do next', nav: 'Next steps',
    intro: 'A simple order to work in, whether this is your first report or your tenth.' },
  h('ol', { class: 'next', role: 'list' },
    first,
    step(2, 'Save or share it', 'Download a PDF to keep a record or to share with your team or agency.',
      h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: onPrint }, icon('download'), 'Download PDF')),
    step(3, 'Re-scan in a few weeks', 'AI picks up new information gradually. Scan again after your changes go live to measure progress.',
      h('a', { class: 'btn btn-secondary btn-sm', href: '/reports.html' }, icon('file'), 'Saved reports'))));
}

function scoreMeaning(d) {
  return h('div', { class: 'callout callout--info meaning' },
    icon('info'),
    h('div', null,
      h('strong', null, 'What this score means for your business'),
      h('p', null, text(d.score_meaning))));
}

/** "How your score is calculated": every point of the score, signal by signal. */
function scoreBreakdown(result) {
  const row = (p) => h('li', { class: 'breakdown__row' },
    h('h3', { class: 'breakdown__label' }, p.label),
    h('div', { class: 'breakdown__bar', role: 'img', 'aria-label': `${p.points} of ${p.max} points` },
      h('span', { style: { '--fill': `${(p.points / p.max) * 100}%` } })),
    h('p', { class: 'breakdown__points mono', 'aria-hidden': 'true' }, h('strong', null, String(p.points)), ` / ${p.max}`),
    h('p', { class: 'breakdown__summary' }, p.summary),
    p.reason && h('p', { class: 'breakdown__reason' }, p.reason));

  return section({ id: 'score', title: 'How your score is calculated', nav: 'Score breakdown',
    intro: 'Your score is the sum of five signals with fixed points, so the same ratings always give the same score.' },
  h('div', { class: 'breakdown card' },
    h('ol', { class: 'breakdown__list', role: 'list' }, result.parts.map(row)),
    h('p', { class: 'breakdown__total' },
      h('span', null, 'Total'),
      h('span', { class: 'mono' }, h('strong', null, String(result.score)), ' / 100'))),
  h('p', { class: 'section-note' },
    `Four of these are the analysis's ratings of the eight answers, chosen from fixed options. The fifth, websites, is counted from the sources AI cited. Your potential of ${result.potential} assumes you win back ${Math.round(POTENTIAL_SHARE * 100)}% of the missing points on each signal.`));
}

function introduction(record) {
  const d = record.data;
  return section({ id: 'introduction', title: 'How AI introduces you', nav: 'Introduction',
    intro: 'How AI would describe you to someone who has never heard of you.' },
  h('figure', { class: 'pull-quote' },
    h('blockquote', null, h('p', null, text(d.cold_intro || d.one_line_summary))),
    h('figcaption', null, 'Synthesized from the live AI answers in this scan')));
}

function whatAISays(d, { locked }) {
  return section({ id: 'quote', title: 'What AI actually says about you', nav: 'What AI says',
    intro: 'The single most revealing line from the eight answers.' },
  h('figure', { class: 'quote-card' },
    icon('quote', { className: 'quote-card__mark' }),
    h('blockquote', null, h('p', null, text(d.best_quote))),
    h('figcaption', null, locked
      ? 'Quoted word for word from the eight AI answers'
      : ['Quoted word for word from the ', h('a', { href: '#questions' }, 'AI answers')])),
  h('div', { class: 'callout' },
    icon('info'),
    h('p', null, "If anything above is wrong, outdated, or off, that's actually useful to know. It means AI doesn't have a clear enough picture of your business yet and is filling in the gaps on its own. The less accurate AI is about you, the more your online presence needs work.")));
}

function perception(d) {
  const vis = visibilityStatus(d.category_visibility);
  return section({ id: 'perception', title: 'Tone and visibility', nav: 'Tone' },
    h('div', { class: 'grid-2' },
      h('article', { class: 'card card-pad metric-card' },
        h('h3', { class: 'h3' }, 'AI sentiment'),
        h('p', { class: 'metric-card__explainer' }, 'How AI chatbots feel about your brand. Not customers, not reviews: just what AI thinks.'),
        sentimentBar(d.sentiment),
        sentimentLegend(d.sentiment),
        has(d.sentiment_meaning) && h('p', { class: 'metric-card__meaning' }, d.sentiment_meaning)),
      h('article', { class: 'card card-pad metric-card' },
        h('h3', { class: 'h3' }, 'Category visibility'),
        h('p', { class: 'metric-card__explainer' }, 'When someone asks AI to recommend a business in your industry, do you come up?'),
        h('p', { class: 'visibility-status', 'data-tier': vis.tier }, h('span', { class: 'dot' }), vis.label),
        has(d.category_visibility_detail) && h('p', { class: 'metric-card__detail' }, d.category_visibility_detail),
        has(d.category_visibility_meaning) && h('p', { class: 'metric-card__meaning' }, d.category_visibility_meaning))));
}

function confusion(d, { locked, onUnlock }) {
  const name = confusionName(d.brand_confusion);
  const body = name
    ? h('div', { class: 'callout callout--warn' },
      icon('split'),
      h('div', null,
        h('strong', null, 'Confusion detected'),
        h('p', null,
          'AI is mixing your brand with ',
          locked ? h('span', { class: 'masked', 'aria-label': 'a brand name shown in the full report' }, '••••••••••') : h('strong', null, name),
          '. Potential customers asking AI for recommendations may be directed to a competitor instead.'),
        locked && h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: onUnlock }, icon('lock'), 'Unlock to see who')))
    : h('div', { class: 'callout callout--ok' },
      icon('shield'),
      h('div', null,
        h('strong', null, 'No confusion detected'),
        h('p', null, 'AI consistently identifies your brand correctly.')));
  return section({ id: 'confusion', title: 'Competitor confusion', nav: 'Confusion',
    intro: 'Whether AI mixes you up with a similarly named business.' }, body);
}

function websites(record) {
  const d = record.data;
  const sites = uniqueSites(d.associated_websites);
  const list = sites.length
    ? h('ul', { class: 'site-list', role: 'list' }, sites.map(({ url, domain }) => {
      const inner = [
        h('span', { class: 'site-list__favicon', 'aria-hidden': 'true' }, domain.charAt(0).toUpperCase()),
        h('span', { class: 'site-list__domain' }, domain),
        record.sample ? h('span', { class: 'site-list__meta' }, 'Sample') : icon('arrowUpRight', { className: 'site-list__arrow' }),
      ];
      return h('li', null, record.sample
        ? h('span', { class: 'site-list__item' }, inner)
        : h('a', { class: 'site-list__item', href: url, target: '_blank', rel: 'noopener noreferrer nofollow' }, inner));
    }))
    : h('p', { class: 'callout' }, icon('globe'), 'No specific websites were found associated with this brand during the scan. This usually means AI has very limited knowledge of your online presence, a sign your digital footprint needs strengthening.');

  return section({ id: 'websites', title: 'Where AI found you online', nav: 'Websites',
    intro: 'Websites AI linked to your brand while answering.' },
  list,
  sites.length > 0 && h('p', { class: 'section-note' },
    h('strong', null, 'What this means: '),
    "These are the websites AI found and linked to your brand during the scan. If you don't recognize them, or if your own website isn't here, AI doesn't clearly connect your brand to your online presence. That directly affects your visibility score.",
    record.sample ? ' (Links are disabled in example reports.)' : ''));
}

const IMPACT = { high: ['High impact', 'excellent'], medium: ['Medium impact', 'good'], low: ['Lower impact', 'unknown'] };
const EFFORT = { quick: 'Quick win', moderate: 'A few days', big: 'Bigger project' };

function tipCard(t, i) {
  const impact = IMPACT[t.impact];
  const effort = EFFORT[t.effort];
  return h('li', { class: 'tip card' },
    h('div', { class: 'tip__head' },
      h('span', { class: 'tip__num mono' }, pad2(i + 1)),
      (impact || effort) && h('p', { class: 'tip__tags' },
        impact && h('span', { class: 'badge', 'data-tier': impact[1] }, impact[0]),
        effort && h('span', { class: 'badge' }, effort))),
    h('h3', { class: 'tip__title' }, text(t.title, `Fix ${i + 1}`)),
    h('p', { class: 'tip__detail' }, text(t.detail)));
}

function plan(d) {
  const tips = (d.improvement_tips || []).map((t, i) => (typeof t === 'object' ? t : { title: `Fix ${i + 1}`, detail: t }));
  const steps = d.ai_visibility_steps || [];
  return section({ id: 'plan', title: 'Improvement plan', nav: 'Improvement plan', premium: true,
    intro: 'Specific fixes for your brand, most impactful first, each rated for impact and effort.' },
  tips.length
    ? h('ol', { class: 'tips', role: 'list' }, tips.map(tipCard))
    : h('p', { class: 'muted' }, 'No fixes were generated for this scan.'),
  steps.length > 0 && h('div', { class: 'steps-block' },
    h('h3', { class: 'h3' }, 'How to make AI see your brand'),
    h('p', { class: 'muted steps-block__sub' }, 'Step-by-step actions that directly improve how well AI recalls you.'),
    h('ol', { class: 'checklist', role: 'list' }, steps.map((s, i) => h('li', null,
      h('span', { class: 'checklist__num mono', 'aria-hidden': 'true' }, String(i + 1)),
      h('div', null,
        h('p', { class: 'checklist__title' }, text(s.step, `Step ${i + 1}`)),
        has(s.why) && h('p', { class: 'checklist__why' }, s.why)))))));
}

function associations(d) {
  const tags = (d.brand_associations || []).filter(has);
  return section({ id: 'associations', title: 'Associations and weak spots', nav: 'Associations', premium: true,
    intro: 'The words AI connects with your brand, and where its picture of you is fragile.' },
  h('div', { class: 'grid-2' },
    h('article', { class: 'card card-pad' },
      h('h3', { class: 'h3' }, 'Brand associations'),
      tags.length
        ? h('ul', { class: 'tag-list assoc-tags', role: 'list' }, tags.map((t) => h('li', { class: 'tag' }, String(t))))
        : h('p', { class: 'muted' }, 'No associations found.'),
      h('dl', { class: 'tone' },
        h('dt', null, 'AI describes your tone as'),
        h('dd', null, text(d.tone_profile, 'Not enough data')))),
    h('article', { class: 'card card-pad weak' },
      h('h3', { class: 'h3' }, icon('alert'), 'Weak spots'),
      h('p', null, text(d.weak_spots)))));
}

function audiences(d) {
  const a = d.audience_visibility || {};
  return section({ id: 'audiences', title: 'How AI presents you to different audiences', nav: 'Audiences', premium: true },
    h('div', { class: 'grid-2' },
      h('article', { class: 'card card-pad audience' },
        h('p', { class: 'audience__tag' }, h('span', { class: 'badge' }, 'Beginner')),
        h('p', null, text(a.beginner))),
      h('article', { class: 'card card-pad audience' },
        h('p', { class: 'audience__tag' }, h('span', { class: 'badge badge--ink' }, 'Expert')),
        h('p', null, text(a.expert)))));
}

function nameAndAnalysis(d) {
  const strong = d.name_rec_good === true;
  return section({ id: 'analysis', title: 'Full analysis', nav: 'Full analysis', premium: true },
    h('div', { class: 'name-row card card-pad' },
      h('div', { class: 'name-row__head' },
        h('h3', { class: 'h3' }, icon('type'), 'Name recognizability'),
        statusLabel(strong ? 'Strong' : 'At risk', strong ? 'excellent' : 'fair')),
      h('p', null, text(d.name_recognizability))),
    h('div', { class: 'analysis-text' }, h('p', null, text(d.full_summary))));
}

const VERDICT = { strong: ['Strong', 'excellent'], partial: ['Partial', 'fair'], missing: ['Missing', 'weak'] };

/** Every question: what the answer means for you, then the answer word for word. */
function questionByQuestion(record) {
  const d = record.data;
  const questions = buildQuestions(record.brand, record.industry);
  const answers = d.raw_responses || [];
  const insights = new Map((d.question_insights || []).map((q) => [q.question, q]));
  const tally = { strong: 0, partial: 0, missing: 0 };
  insights.forEach((q) => { if (q.verdict in tally) tally[q.verdict] += 1; });

  return section({ id: 'questions', title: 'Question by question', nav: 'Questions', premium: true,
    intro: 'All eight questions, what each answer means for you, and the answer word for word. Four used live web search; four test what AI already remembers, without searching.' },
  insights.size > 0 && h('ul', { class: 'verdict-tally', role: 'list', 'aria-label': 'Verdicts across the eight answers' },
    Object.entries(tally).map(([key, n]) => h('li', null, statusLabel(`${n} ${VERDICT[key][0].toLowerCase()}`, VERDICT[key][1])))),
  h('ol', { class: 'qa-list', role: 'list' }, questions.map((q, i) => {
    const insight = insights.get(i + 1);
    const verdict = insight && VERDICT[insight.verdict];
    return h('li', { class: 'qa card', id: `q${i + 1}` },
      h('div', { class: 'qa__head' },
        h('span', { class: 'qa__num mono' }, `Q${i + 1}`),
        h('h3', { class: 'qa__label' }, q.label),
        verdict && statusLabel(verdict[0], verdict[1])),
      insight && h('p', { class: 'qa__takeaway' }, insight.takeaway),
      h('details', { class: 'qa__answer' },
        h('summary', null,
          h('span', null, 'Read the full answer'),
          h('span', { class: `badge ${q.kind === 'search' ? 'badge--accent' : ''}` }, KIND_LABEL[q.kind]),
          icon('chevronDown', { className: 'disclosure__chevron' })),
        h('p', { class: 'raw__prompt mono' }, q.prompt),
        h('p', { class: 'raw__answer' }, text(answers[i], 'No answer was returned for this question.'))));
  })));
}

function competitors(d) {
  const list = d.competitors || [];
  return section({ id: 'competitors', title: 'Who AI names besides you', nav: 'Competitors', premium: true,
    intro: 'Other businesses the answers bring up for your category, most prominent first. Every name here appears in the AI answers; none are added.' },
  list.length
    ? h('ol', { class: 'rivals', role: 'list' }, list.map((c, i) => h('li', { class: 'rival' },
      h('span', { class: 'rival__num mono', 'aria-hidden': 'true' }, String(i + 1)),
      h('div', null,
        h('h3', { class: 'rival__name' }, c.name),
        has(c.why) && h('p', { class: 'rival__why' }, c.why)))))
    : h('div', { class: 'callout callout--ok' }, icon('shield'),
      h('div', null, h('strong', null, 'No competitors named'), h('p', null, 'None of the eight answers pointed people to another business instead of you.'))));
}

function claims(d) {
  const list = d.claims || [];
  if (!list.length) return null;
  return section({ id: 'claims', title: 'Facts AI states about you', nav: 'Facts to check', premium: true,
    intro: 'Specific things AI tells people about your business. Check each one: anything wrong here is being repeated to customers.' },
  h('ul', { class: 'claims card', role: 'list' }, list.map((c) => h('li', { class: 'claim' },
    icon('check', { className: 'claim__icon' }),
    h('p', { class: 'claim__text' }, c.claim),
    c.question && h('a', { class: 'claim__source mono', href: `#q${c.question}`, 'aria-label': `From question ${c.question}` }, `Q${c.question}`)))));
}

function contentIdeas(d) {
  const list = d.content_ideas || [];
  if (!list.length) return null;
  return section({ id: 'content', title: 'What to publish next', nav: 'Content ideas', premium: true,
    intro: 'Pages or posts that would fill the gaps in what AI knows about you. AI learns from what is written about you, so these are the most direct way to change its answers.' },
  h('ol', { class: 'ideas', role: 'list' }, list.map((c, i) => h('li', { class: 'idea card' },
    h('span', { class: 'idea__num mono' }, pad2(i + 1)),
    h('div', null,
      h('h3', { class: 'idea__title' }, c.title),
      has(c.why) && h('p', { class: 'idea__why' }, c.why))))));
}

function teaser(d) {
  const first = (d.improvement_tips || [])[0];
  if (!first) return null;
  const t = typeof first === 'object' ? first : { title: 'Fix 1', detail: first };
  return section({ id: 'plan', title: 'Improvement plan', nav: 'Improvement plan',
    intro: 'Your #1 fix is free. The full report has the rest, each rated for impact and effort.' },
  h('ol', { class: 'tips tips--teaser', role: 'list' }, tipCard(t, 0)));
}

/** What a locked tab is missing, as a plain list, with one way to unlock. */
function lockedNote(items) {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return h('aside', { class: 'locked-note card', 'aria-label': 'In the full report' },
    h('div', { class: 'locked-note__head' },
      h('span', { class: 'locked-note__icon' }, icon('lock')),
      h('div', null,
        h('h2', { class: 'locked-note__title' }, `${list.length} more ${list.length === 1 ? 'section' : 'sections'} in the full report`),
        h('p', { class: 'locked-note__sub' }, 'Written for your brand from this scan\'s answers.'))),
    h('ul', { class: 'locked-note__list', role: 'list' }, list.map((item) => h('li', null, icon('lock'), item))),
    h('a', { class: 'btn btn-primary', href: '#unlock' }, `Unlock the full report: ${priceLabel()}`, icon('arrowRight')));
}

function competitorCta(record, onCompetitor) {
  const input = h('input', { class: 'input', id: 'competitor', name: 'competitor', type: 'text', maxlength: '60', placeholder: 'Competitor name', autocomplete: 'off', required: true });
  return h('aside', { class: 'competitor card', 'aria-labelledby': 'competitor-title' },
    h('div', null,
      h('h2', { class: 'h3', id: 'competitor-title' }, 'How does a competitor compare?'),
      h('p', { class: 'muted' }, `Scan another brand${record.industry ? ` in ${record.industry}` : ''} and see how AI positions them against you.`)),
    h('form', { class: 'competitor__form', onsubmit: (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      onCompetitor?.(name);
    } },
    h('label', { class: 'visually-hidden', for: 'competitor' }, 'Competitor name'),
    input,
    h('button', { class: 'btn btn-primary', type: 'submit' }, 'Scan', icon('arrowRight'))));
}

// ---------------------------------------------------------------------------

/** "Next: What to fix →" links at the end of each tab, so a reader is never left wondering where to go. */
function pager(prev, next) {
  return h('nav', { class: 'tab-pager', 'aria-label': 'Report pages' },
    prev ? h('a', { class: 'btn btn-ghost tab-pager__prev', href: `#${prev.id}` }, icon('arrowLeft'), prev.label) : h('span'),
    next && h('a', { class: 'btn btn-secondary tab-pager__next', href: `#${next.id}` },
      h('span', { class: 'tab-pager__hint' }, next.hint ?? 'Next:'), next.label, icon('arrowRight')));
}

function notice(record) {
  const d = record.data;
  if (record.sample) {
    return h('p', { class: 'report-notice' },
      icon('info'),
      h('span', null,
        h('strong', null, 'Fictional example.'),
        ` ${displayBrand(record.brand)} is made up, but this is the complete report a scan produces, with every paid section open. `,
        h('a', { href: '/#scan' }, 'Scan your own brand')));
  }
  if (d.mock) {
    return h('p', { class: 'report-notice report-notice--warn' },
      icon('alert'),
      h('span', null,
        h('strong', null, 'Test scan with mock data.'),
        ' A local test server made this report without calling AI, so every answer is placeholder text.'));
  }
  return null;
}

export const REPORT_TABS = Object.freeze([
  { id: 'summary', label: 'Summary', short: 'Summary', icon: 'gauge' },
  { id: 'says', label: 'What AI says', short: 'AI says', icon: 'message' },
  { id: 'fix', label: 'What to fix', short: 'Fixes', icon: 'listChecks' },
  { id: 'scoring', label: 'How it’s scored', short: 'Scoring', icon: 'layers' },
]);

/**
 * The report as four tabs: Summary (the answer, on one screen), What AI says
 * (the evidence in AI's own words), What to fix (the plan) and How it's scored
 * (the rubric, the sources and every raw answer). Each fact lives in one tab.
 *
 * @returns {{ header: Element, body: Element, tabs: ReturnType<typeof createTabs> }}
 */
export function buildReport(record, {
  locked = false, justUnlocked = false, status = null, actions, paywall, onUnlock, onCompetitor, onPrint, onSelectTab,
} = {}) {
  const d = record.data || {};
  const brand = displayBrand(record.brand);
  const isSample = record.sample && !record.example;

  const header = h('header', { class: 'report-head' },
    h('nav', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' },
      isSample ? h('a', { href: '/' }, 'Home') : h('a', { href: '/reports.html' }, 'Saved reports'),
      icon('chevronRight'),
      h('span', { 'aria-current': 'page' }, isSample ? 'Example report' : brand)),
    h('div', { class: 'report-head__row' },
      h('div', { class: 'report-head__title' },
        h('p', { class: 'eyebrow' }, record.sample ? 'Example AI perception report' : 'AI perception report'),
        h('h1', { class: 'h1' }, brand),
        h('ul', { class: 'report-meta', role: 'list' },
          h('li', null, record.industry || 'General business'),
          h('li', null, `Scanned ${formatDate(d.generated_at ?? record.ts)}`),
          h('li', null, d.mock ? 'Mock data, no AI called' : '8 questions, 4 with live web search'),
          locked && h('li', null, 'Free version'))),
      actions));

  // Reports saved before the rubric existed have no signals and keep their original score.
  const scored = scoreReport(d);
  const [summaryTab, saysTab, fixTab, scoringTab] = REPORT_TABS;

  const summaryPanel = [
    justUnlocked && h('div', { class: 'callout callout--ok', role: 'status' },
      icon('check'),
      h('div', null, h('strong', null, justUnlocked === 'credit' ? 'Bundle credit used. Your full report is unlocked.' : 'Payment confirmed. Your full report is unlocked.'),
        h('p', null, `Every section for ${brand} is open now, and it's saved in this browser.`))),
    d.is_unknown && h('div', { class: 'callout callout--warn' },
      icon('alert'),
      h('div', null, h('strong', null, 'AI has limited information about you'),
        h('p', null, text(d.unknown_reason, 'AI has limited data about this brand.')))),
    summary(record, { locked, explained: Boolean(scored) }),
    atAGlance(record, { locked }),
    scoreMeaning(d),
    h('div', { class: 'summary-foot' },
      h('a', { class: 'link-arrow', href: '#guide' }, icon('info'), 'New here? How to read this report'),
      pager(null, { ...saysTab, hint: 'Read on:' })),
  ];

  const inside = d.premium_summary || {};
  const saysPanel = [
    introduction(record),
    whatAISays(d, { locked }),
    perception(d),
    confusion(d, { locked, onUnlock }),
    ...(locked
      ? [lockedNote([
        inside.competitors > 0 && `Who AI names besides you (${inside.competitors})`,
        inside.confusion && 'The brand AI confuses you with',
        'Associations, tone and weak spots',
        'How AI presents you to beginners and to experts',
        `Question by question: ${inside.questions > 0 ? 'a verdict on each answer, and ' : ''}all ${inside.answers || 8} answers word for word`,
        inside.claims > 0 && `Facts AI states about you, to check (${inside.claims})`,
        'The full written analysis',
      ])]
      : [
        competitors(d),
        associations(d),
        audiences(d),
        questionByQuestion(record),
        claims(d),
        nameAndAnalysis(d),
      ]),
    pager(summaryTab, fixTab),
  ];

  const fixPanel = [
    ...(locked
      ? [teaser(d), paywall]
      : [plan(d), contentIdeas(d)]),
    nextSteps(record, { onPrint }),
    competitorCta(record, onCompetitor),
    pager(saysTab, scoringTab),
  ];

  const scoringPanel = [
    scored && scoreBreakdown(scored),
    websites(record),
    readingGuide(),
    pager(fixTab, { ...summaryTab, hint: 'Back to', label: 'Summary' }),
  ];

  const tabs = createTabs(
    REPORT_TABS.map((tab, i) => ({ ...tab, panel: [summaryPanel, saysPanel, fixPanel, scoringPanel][i] })),
    { label: `${brand} report`, onSelect: onSelectTab },
  );

  const body = h('div', { class: 'report-body' },
    status,
    notice(record),
    h('div', { class: 'tabs-bar' }, tabs.list),
    tabs.panels);

  return { header, body, tabs };
}
