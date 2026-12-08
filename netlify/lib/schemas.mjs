// Strict JSON schemas for the two analysis calls (OpenAI Structured Outputs).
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

export const PREMIUM_SCHEMA = object({
  improvement_tips: {
    type: 'array',
    description: 'Exactly three specific, prioritized actions, most impactful first.',
    items: object({ title: text('A short, specific action.'), detail: text('One sentence on how to do it.') }),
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

/** The Responses API `text.format` value for a schema. */
export const jsonSchemaFormat = (name, schema) => ({ format: { type: 'json_schema', name, strict: true, schema } });
