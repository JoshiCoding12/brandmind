// Sample report for a FICTIONAL brand. It uses exactly the same data shape a
// real scan produces, and is rendered by the same report renderer. It is
// always labelled as an example in the UI, and its links are not clickable.
// Like a real scan, its score is calculated from the signals by the rubric.

import { withScore } from '../shared/score.js';

export const SAMPLE_REPORT = Object.freeze({
  id: 'sample',
  sample: true,
  brand: 'Fernhollow Coffee Roasters',
  industry: 'Specialty coffee',
  ts: Date.UTC(2026, 11, 7, 15, 30),
  unlocked: true,
  data: withScore({
    signals: {
      knowledge: 'basic',
      knowledge_reason: 'AI knows you are a light-roast specialty roaster with a café in Portland, but has few details beyond that.',
      consistency: 'high',
      consistency_reason: 'The answers agree on what you sell and where you are; the one slip is a mix-up with a similarly named café.',
    },
    unknown_reason: null,
    top_association: 'Light-roast specialist',
    one_line_summary: 'AI sees Fernhollow as a respected local roaster, but rarely brings it up when people ask where to buy specialty coffee beyond Portland.',
    cold_intro: 'Fernhollow Coffee Roasters is a small-batch specialty roaster in Portland, Oregon, known for light-roast single origins and a relaxed neighborhood café on the east side.',
    best_quote: 'Fernhollow is often praised for its light roasts and friendly baristas, though some reviewers mention limited seating and prices above nearby chains.',
    score_meaning: 'When someone asks AI about coffee in Portland, you have a real chance of being mentioned, especially for light roasts. Outside your city, AI rarely brings you up, so people buying beans online are being pointed to bigger roasters first.',
    sentiment: { positive: 58, neutral: 34, negative: 8 },
    sentiment_meaning: 'Most of what AI says about you is positive, and the negatives are minor (seating and price), not reputation problems. The large neutral share means AI knows the facts about you but has few strong opinions to repeat.',
    category_visibility: 'sometimes',
    category_visibility_detail: 'You appear in AI answers for "best light roast coffee in Portland", but not for broader questions like "best specialty coffee beans to order online".',
    category_visibility_meaning: 'Local discovery through AI is working for you; national, online-order discovery is not. That gap is where most of your upside from AI-driven traffic sits.',
    brand_confusion: 'Fernholm Café',
    improvement_tips: [
      { title: 'Publish an About page AI can quote', detail: 'State when you were founded, where you roast, what you are known for and where you ship, in plain factual sentences rather than marketing copy.' },
      { title: 'Separate yourself from Fernholm Café', detail: 'Use your full name, Fernhollow Coffee Roasters, on every profile and mention your Portland roastery so AI stops blending the two businesses.' },
      { title: 'Get listed where AI looks for roasters', detail: 'Submit your beans to roaster directories and coffee review sites that AI cites when people ask where to buy specialty coffee online.' },
    ],
    ai_visibility_steps: [
      { step: 'Make your website the source of truth', why: 'AI repeats facts it can find stated plainly; a structured About page and clear product pages give it something accurate to quote.' },
      { step: 'Keep your name identical everywhere', why: 'Consistent naming across Google, Instagram, Yelp and directories helps AI connect every mention to the same business.' },
      { step: 'Earn mentions from local press and coffee blogs', why: 'Independent articles carry more weight with AI than your own site when it decides who to recommend.' },
      { step: 'Add structured data to your online shop', why: 'Product and organization markup tells AI that you sell and ship beans, not just serve coffee in a café.' },
    ],
    brand_associations: ['Light roasts', 'Single origin', 'Portland', 'Neighborhood café', 'Friendly staff'],
    tone_profile: 'Warm and unpretentious',
    weak_spots: 'AI sometimes mixes you up with Fernholm Café, a different business with a similar name. It also has little to say about your online shop, so people asking where to order beans are unlikely to hear about you.',
    audience_visibility: {
      beginner: 'AI describes Fernhollow as an approachable local café with good coffee and a relaxed atmosphere: a safe pick for someone new to specialty coffee in Portland.',
      expert: 'For experienced coffee drinkers, AI highlights your light-roast single origins and roasting style, but offers few specifics about sourcing, which experts often look for.',
    },
    name_recognizability: 'Your name is distinctive within coffee, but close enough to Fernholm Café that AI occasionally merges the two. Using your full name consistently reduces that risk.',
    name_rec_good: false,
    full_summary: 'AI has a clear and mostly positive picture of Fernhollow Coffee Roasters as a Portland roaster known for light roasts and a friendly café. That picture is local: you show up in city-specific questions but rarely in broader ones about buying specialty beans online. The main risks are confusion with a similarly named café and thin information about your online shop. Fixing naming consistency and giving AI clear, quotable facts about what you sell and ship are the fastest ways to raise your score.',
    raw_responses: [
      'Fernhollow Coffee Roasters is an independent specialty coffee roaster based in Portland, Oregon. It roasts in small batches with a focus on light-roast, single-origin coffees, sells whole beans through its website, and runs a café on the city\'s east side. Local guides describe it as a neighborhood favorite rather than a national brand.',
      'Positive: customers praise the light roasts, the knowledgeable and friendly staff, and the café\'s relaxed atmosphere. Negative: some reviews mention limited seating, weekend waits, and prices that are higher than nearby chains. Overall, sentiment in local reviews is clearly positive.',
      'For Portland specifically, yes. Fernhollow would be a reasonable mention for someone who likes light roasts. For a general "best specialty coffee roasters" question, I would more likely recommend larger, widely reviewed roasters with national distribution.',
      'There is some potential for confusion with Fernholm Café, a separately owned café with a similar name. A few listings and reviews appear to mix the two, which can blur which business is being described.',
      'Light-roast single origins; small-batch roasting; Portland neighborhood café; friendly, unhurried service.',
      'Fernhollow suits coffee drinkers who prefer bright, light-roasted coffee and value an independent local café. Its ideal customer is a Portland resident or visitor who cares more about origin and roast style than speed or price.',
      'The brand comes across as warm, unpretentious and community-minded. Its communication is friendly and informative, focused on the coffee itself rather than hype.',
      'Generally positive. Three adjectives: approachable, quality-focused, local.',
    ],
    associated_websites: [
      'https://fernhollowcoffee.com',
      'https://www.instagram.com/fernhollowcoffee',
      'https://www.yelp.com/biz/fernhollow-coffee-roasters-portland',
      'https://www.google.com/maps/search/fernhollow+coffee+roasters',
    ],
  }),
});
