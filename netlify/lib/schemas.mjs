// Strict JSON schemas for the three analysis calls (OpenAI Structured Outputs).
// With strict: true the model's reply must match the schema exactly: every
// field present, no extra fields, enums respected. report.mjs still checks the
// result, because a schema can't promise the text is sensible.

import { CONSISTENCY_LEVELS, KNOWLEDGE_LEVELS } from '../../public/js/shared/score.js';

const text = (description) => ({ type: 'string', description });
const nullableText = (description) => ({ type: ['string', 'null'], description });

function object(properties) {
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}

export const CORE_SCHEMA = object({
  signals: object({
    knowledge: {
      type: 'string',
      enum: [...KNOWLEDGE_LEVELS],
      description: 'How much the answers know about this business. none: no information at all. thin: knows it exists but almost nothing else. basic: correct basics (what it does, where, for whom) with little detail. detailed: specific, accurate details across several answers.',
    },
    knowledge_reason: text('One sentence, to the business owner, explaining that rating.'),
    consistency: {
      type: 'string',
      enum: [...CONSISTENCY_LEVELS],
      description: 'Whether the answers describe the same business the same way. low: contradictory, patchy, or too little to compare. medium: mostly consistent with gaps. high: every answer agrees.',
    },
    consistency_reason: text('One sentence, to the business owner, explaining that rating.'),
  }),
  unknown_reason: nullableText('If the answers have little or no information about the business, a brief reason why. Otherwise null.'),
  top_association: text('The dominant word or short phrase AI associates with the brand.'),
  one_line_summary: text('One punchy sentence capturing how AI perceives the brand.'),
  cold_intro: text('Exactly how AI would introduce this brand to someone who has never heard of it, in one natural sentence.'),
  best_quote: text('The single most revealing quote or finding from the answers.'),
  score_meaning: text('Two plain sentences on what this level of AI visibility means day to day for the business. Do not state a number. If AI knows little, frame it as an opportunity, never as "invisible".'),
  sentiment: object({
    positive: { type: 'integer', description: 'Percent of positive statements, 0 to 100.' },
    neutral: { type: 'integer', description: 'Percent of neutral statements, 0 to 100.' },
    negative: { type: 'integer', description: 'Percent of negative statements, 0 to 100. The three must add up to 100.' },
  }),
  sentiment_meaning: text('Two sentences explaining what the sentiment split means for the business.'),
  category_visibility: {
    type: 'string',
    enum: ['yes', 'no', 'sometimes'],
    description: 'Whether AI recommends the brand when asked for businesses in its category, judged mainly from Q3.',
  },
  category_visibility_detail: text('One sentence: in which category questions AI does or does not recommend them.'),
  category_visibility_meaning: text('One or two sentences: what this means for customers arriving from AI.'),
  brand_confusion: nullableText('The name of a different business the brand is confused with, or null if there is no confusion.'),
});

export const IMPACT_LEVELS = Object.freeze(['high', 'medium', 'low']);
export const EFFORT_LEVELS = Object.freeze(['quick', 'moderate', 'big']);
export const VERDICTS = Object.freeze(['strong', 'partial', 'missing']);

export const PREMIUM_SCHEMA = object({
  improvement_tips: {
    type: 'array',
    description: 'Exactly five specific, prioritized actions, most impactful first.',
    items: object({
      title: text('A short, specific action.'),
      detail: text('One or two sentences on how to do it, specific to this business.'),
      impact: { type: 'string', enum: [...IMPACT_LEVELS], description: 'How much this should change what AI says about the brand.' },
      effort: { type: 'string', enum: [...EFFORT_LEVELS], description: 'quick: an afternoon. moderate: a few days. big: weeks or ongoing.' },
    }),
  },
  ai_visibility_steps: {
    type: 'array',
    description: 'Exactly four steps that improve how AI understands and recommends the brand.',
    items: object({ step: text('Step title.'), why: text('One sentence on why this helps AI perception.') }),
  },
  brand_associations: { type: 'array', description: 'Five words or short phrases AI links to the brand.', items: { type: 'string' } },
  tone_profile: text('A word or short phrase for how the brand communicates, as AI sees it.'),
  weak_spots: text('Two or three plain sentences on the biggest risks in how AI perceives the brand.'),
  audience_visibility: object({
    beginner: text('Two or three sentences: how AI presents the brand to a newcomer to the category.'),
    expert: text('Two or three sentences: how AI presents the brand to an experienced buyer.'),
  }),
  name_recognizability: text('Two sentences: is the name distinctive and memorable to AI?'),
  name_rec_good: { type: 'boolean', description: 'True if the name is distinctive and unlikely to be confused.' },
  full_summary: text('Four or five specific, honest sentences giving the complete picture.'),
});

// The deep dive: evidence pulled out of the eight answers, so the owner can see
// exactly where AI's picture of them comes from.
export const DEEP_SCHEMA = object({
  question_insights: {
    type: 'array',
    description: 'One entry for each of the eight questions, Q1 to Q8, in order.',
    items: object({
      question: { type: 'integer', description: 'The question number, 1 to 8.' },
      verdict: {
        type: 'string',
        enum: [...VERDICTS],
        description: 'strong: the answer knows the business and says specific, useful things. partial: vague, generic, or partly wrong. missing: the answer does not know the business, or the question failed.',
      },
      takeaway: text('One sentence to the owner: what this answer means for them.'),
    }),
  },
  competitors: {
    type: 'array',
    description: 'Other businesses the answers name in the same category, most prominent first, at most five. Use only names that appear in the answers, spelled as they appear. Never invent one. Empty if none are named.',
    items: object({
      name: text('The business name, exactly as written in the answers.'),
      why: text('One sentence: what the answers say about them, or why AI brings them up.'),
    }),
  },
  claims: {
    type: 'array',
    description: 'Up to six specific statements the answers make about the business (what it sells, where it is, prices, people, history, awards), so the owner can check each one is right. Only statements the answers actually make.',
    items: object({
      claim: text('The statement, in plain words.'),
      question: { type: 'integer', description: 'The question number, 1 to 8, where it appears.' },
    }),
  },
  content_ideas: {
    type: 'array',
    description: 'Exactly three pages or posts the business should publish so AI can answer questions about it better. Each must fill a gap visible in these answers.',
    items: object({
      title: text('A working title for the page or post.'),
      why: text('One sentence: which gap in the answers it fills.'),
    }),
  },
});

/** The Responses API `text.format` value for a schema. */
export const jsonSchemaFormat = (name, schema) => ({ format: { type: 'json_schema', name, strict: true, schema } });
