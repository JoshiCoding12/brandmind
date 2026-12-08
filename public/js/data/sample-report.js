// Example report for a FICTIONAL brand (every business named in it is made
// up too). It uses exactly the same data shape a real scan produces, with every
// paid section filled in, and is rendered by the same report renderer. It is
// always labelled as a fictional example, and its links are not clickable.
// Like a real scan, its score is calculated from the signals by the rubric, and
// every competitor it lists is named in its own answers.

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
      { title: 'Publish an About page AI can quote', detail: 'State when you were founded, where you roast, what you are known for and where you ship, in plain factual sentences rather than marketing copy.', impact: 'high', effort: 'quick' },
      { title: 'Separate yourself from Fernholm Café', detail: 'Use your full name, Fernhollow Coffee Roasters, on every profile and mention your Portland roastery so AI stops blending the two businesses.', impact: 'high', effort: 'moderate' },
      { title: 'Get listed where AI looks for roasters', detail: 'Submit your beans to roaster directories and coffee review sites that AI cites when people ask where to buy specialty coffee online.', impact: 'high', effort: 'moderate' },
      { title: 'Write about where your coffee comes from', detail: 'AI gives experienced buyers few specifics about your sourcing. A page per origin, with the farm, the process and why you chose it, gives it something to say.', impact: 'medium', effort: 'moderate' },
      { title: 'Ask online customers for reviews', detail: 'Almost every review AI quotes is about the café. A short follow-up email after a bean order would add reviews of the product people buy online.', impact: 'medium', effort: 'quick' },
    ],
    ai_visibility_steps: [
      { step: 'Make your website the source of truth', why: 'AI repeats facts it can find stated plainly; a structured About page and clear product pages give it something accurate to quote.' },
      { step: 'Keep your name identical everywhere', why: 'Consistent naming across Google, Instagram, Yelp and directories helps AI connect every mention to the same business.' },
      { step: 'Earn mentions from local press and coffee blogs', why: 'Independent articles carry more weight with AI than your own site when it decides who to recommend.' },
      { step: 'Ask your web developer to label your online shop', why: 'A few hidden labels on your shop pages tell AI that you sell and ship beans, not just serve coffee in a café.' },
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
    competitors: [
      { name: 'Northline Coffee', why: 'Named first when AI is asked for specialty roasters to buy from online, because it ships nationally and is widely reviewed.' },
      { name: 'Copperleaf Roasters', why: 'Recommended alongside Northline as a larger roaster with national distribution.' },
      { name: 'Ridgeway Roasting Co.', why: 'Listed next to you as a Portland neighborhood favorite, so it competes with you for local recommendations.' },
    ],
    question_insights: [
      { question: 1, verdict: 'strong', takeaway: 'AI describes you accurately: a Portland small-batch roaster with an east-side café and an online shop.' },
      { question: 2, verdict: 'strong', takeaway: 'The praise is specific (light roasts, friendly staff) and the complaints are minor and about the café, not the coffee.' },
      { question: 3, verdict: 'partial', takeaway: 'AI recommends you for Portland, but sends anyone buying beans online to bigger roasters.' },
      { question: 4, verdict: 'partial', takeaway: 'AI knows about the mix-up with Fernholm Café, so some answers may describe the wrong business.' },
      { question: 5, verdict: 'strong', takeaway: 'AI\'s short description of you is accurate and on-brand.' },
      { question: 6, verdict: 'strong', takeaway: 'AI has a clear picture of your ideal customer: light-roast fans who value an independent café.' },
      { question: 7, verdict: 'partial', takeaway: 'Positive but generic: AI has few examples of your own voice to draw on.' },
      { question: 8, verdict: 'strong', takeaway: 'The three adjectives AI picks (approachable, quality-focused, local) are ones you would choose yourself.' },
    ],
    claims: [
      { claim: 'You roast in small batches in Portland, Oregon.', question: 1 },
      { claim: 'You focus on light-roast, single-origin coffees.', question: 1 },
      { claim: 'You sell whole beans through your website.', question: 1 },
      { claim: 'Your café is on the east side of Portland.', question: 1 },
      { claim: 'Your prices are higher than nearby chains.', question: 2 },
      { claim: 'Your café has limited seating and weekend waits.', question: 2 },
    ],
    content_ideas: [
      { title: 'Order Fernhollow beans online: what we roast and where we ship', why: 'AI has almost nothing to say about your online shop, so it sends online buyers to roasters that do explain theirs.' },
      { title: 'About Fernhollow Coffee Roasters (not Fernholm Café)', why: 'One plain page with your full name, address and founding story gives AI a clear way to tell the two businesses apart.' },
      { title: 'Our origins: the farms behind each single origin', why: 'Experienced buyers ask AI about sourcing, and the answers have no specifics about yours.' },
    ],
    raw_responses: [
      'Fernhollow Coffee Roasters is an independent specialty coffee roaster based in Portland, Oregon. It roasts in small batches with a focus on light-roast, single-origin coffees, sells whole beans through its website, and runs a café on the city\'s east side. Local guides list it alongside Ridgeway Roasting Co. as a neighborhood favorite rather than a national brand.',
      'Positive: customers praise the light roasts, the knowledgeable and friendly staff, and the café\'s relaxed atmosphere. Negative: some reviews mention limited seating, weekend waits, and prices that are higher than nearby chains. Overall, sentiment in local reviews is clearly positive.',
      'For Portland specifically, yes. Fernhollow would be a reasonable mention for someone who likes light roasts. For a general "best specialty coffee roasters" question, I would more likely recommend larger, widely reviewed roasters with national distribution, such as Northline Coffee or Copperleaf Roasters.',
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
