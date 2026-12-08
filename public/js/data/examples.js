// Example reports shown in Saved reports so a first-time visitor can see how
// the library works before running a scan. All four brands are FICTIONAL, use
// the exact data shape a real scan produces, and are always labelled as
// examples. Visitors can remove them (and bring them back); nothing about them
// is stored except which ones are hidden.

import { SAMPLE_REPORT } from './sample-report.js';
import { withScore } from '../shared/score.js';

const example = (record) => Object.freeze({ ...record, example: true, sample: true, unlocked: true });

export const EXAMPLES = Object.freeze([
  example({
    id: 'example-tallyroot',
    brand: 'Tallyroot',
    industry: 'Invoicing software',
    ts: Date.UTC(2026, 11, 5, 10, 0),
    data: withScore({
      signals: {
        knowledge: 'detailed',
        knowledge_reason: 'Every answer describes what Tallyroot does, who it is for and how it works, with specific features.',
        consistency: 'high',
        consistency_reason: 'All eight answers describe you the same way: invoicing for freelancers and small studios.',
      },
      unknown_reason: null,
      top_association: 'Freelancer invoicing',
      one_line_summary: 'AI knows Tallyroot well and recommends it by name when freelancers ask how to send invoices and get paid faster.',
      cold_intro: 'Tallyroot is an online invoicing tool for freelancers and small studios that sends branded invoices, chases late payments automatically and syncs with common accounting software.',
      best_quote: 'For a freelancer who mostly needs clean invoices and automatic payment reminders, Tallyroot is one of the simplest options to set up.',
      score_meaning: 'When someone asks AI which invoicing tool to use as a freelancer, you are regularly named among the first few options. That means AI is already sending you people who are close to signing up.',
      sentiment: { positive: 71, neutral: 24, negative: 5 },
      sentiment_meaning: 'AI repeats a clearly positive story about ease of use and fast payments. The small negative share is about pricing for larger teams, which matters only if you plan to sell to agencies.',
      category_visibility: 'yes',
      category_visibility_detail: 'You are named in answers to "best invoicing software for freelancers" and "how to automate payment reminders".',
      category_visibility_meaning: 'People who arrive from AI already know what you do and who you are for, so they tend to be ready to try the product.',
      brand_confusion: null,
      improvement_tips: [
        { title: 'Publish a clear pricing page for teams', detail: 'AI mentions that team pricing is hard to find; one plain table with per-seat prices removes the only recurring complaint.', impact: 'high', effort: 'quick' },
        { title: 'Show up in agency comparisons', detail: 'Write an honest comparison page for studios of 5 to 20 people, the one segment where AI rarely suggests you.', impact: 'high', effort: 'moderate' },
        { title: 'Keep review profiles current', detail: 'Ask recent customers for reviews on the software directories AI cites, so its picture of you stays up to date.', impact: 'medium', effort: 'quick' },
        { title: 'Show that reporting is improving', detail: 'AI calls your reporting basic. A public changelog and a short reporting guide give it newer facts to repeat.', impact: 'medium', effort: 'moderate' },
        { title: 'Explain when an accounting suite is the better fit', detail: 'Answering this honestly on your site helps AI recommend you to the right people and stops mismatched trials.', impact: 'low', effort: 'quick' },
      ],
      ai_visibility_steps: [
        { step: 'Answer the questions buyers ask AI', why: 'A help article titled the way people ask ("How do I send a recurring invoice?") is easy for AI to find and quote.' },
        { step: 'State your integrations plainly', why: 'AI often lists tools by what they connect to, and a single integrations page makes you easy to include.' },
        { step: 'Add product and organization markup', why: 'Structured data confirms your name, category and pricing so AI does not have to guess.' },
        { step: 'Earn mentions in agency publications', why: 'Independent coverage in the segment you want to grow is what moves AI recommendations there.' },
      ],
      brand_associations: ['Freelancers', 'Automatic reminders', 'Simple setup', 'Get paid faster', 'Accounting sync'],
      tone_profile: 'Friendly and practical',
      weak_spots: 'AI sees you as a freelancer tool, so you are rarely suggested to small agencies even though you support teams. A few answers describe team pricing as unclear.',
      audience_visibility: {
        beginner: 'AI presents Tallyroot as an easy first invoicing tool that a new freelancer can set up in an afternoon, which matches what beginners ask for.',
        expert: 'For experienced finance users, AI notes the accounting sync and reminder rules but suggests heavier tools for complex billing like retainers across many clients.',
      },
      name_recognizability: 'Your name is distinctive, short and not shared with any other business AI knows, so it is always attributed correctly.',
      name_rec_good: true,
      full_summary: 'AI has a strong, accurate and positive picture of Tallyroot as a simple invoicing tool for freelancers that helps them get paid faster. You are recommended by name in the questions that matter most for your core audience. The opportunity is the next segment up: small agencies rarely hear about you, and team pricing is described as unclear. Clear team pricing and a few agency-focused pages are the fastest way to extend what is already working.',
      competitors: [
        { name: 'Ledgerly', why: 'Named next to you as one of the larger, better-known invoicing tools.' },
        { name: 'InvoiceNest', why: 'Also named as a bigger alternative, most likely for teams that need more reporting.' },
      ],
      question_insights: [
        { question: 1, verdict: 'strong', takeaway: 'AI knows exactly what you do and who you are for, down to reminders and accounting sync.' },
        { question: 2, verdict: 'strong', takeaway: 'The praise is specific and the only real complaint, unclear team pricing, is easy to fix.' },
        { question: 3, verdict: 'partial', takeaway: 'AI recommends you, but as one option next to bigger names rather than first choice.' },
        { question: 4, verdict: 'strong', takeaway: 'Your name is unique, so AI never mixes you up with anyone.' },
        { question: 5, verdict: 'strong', takeaway: 'AI sums you up in the same three strengths you lead with.' },
        { question: 6, verdict: 'strong', takeaway: 'AI describes your ideal customer precisely: solo freelancers and small studios.' },
        { question: 7, verdict: 'strong', takeaway: 'AI picks up your plain, friendly voice.' },
        { question: 8, verdict: 'strong', takeaway: 'Simple, reliable, freelancer-friendly: the adjectives you would want.' },
      ],
      claims: [
        { claim: 'You send automatic reminders for late payments.', question: 1 },
        { claim: 'You accept card and bank payments.', question: 1 },
        { claim: 'You sync with popular accounting software.', question: 1 },
        { claim: 'Your team plans and per-seat pricing are not explained clearly.', question: 2 },
        { claim: 'Your reporting is basic compared with full accounting suites.', question: 2 },
        { claim: 'Setting up takes minutes rather than days.', question: 5 },
      ],
      content_ideas: [
        { title: 'Tallyroot for studios: team plans and per-seat pricing', why: 'The only recurring complaint in the answers is that team pricing is unclear.' },
        { title: 'Tallyroot or a full accounting suite: which do you need?', why: 'AI compares your reporting with accounting suites; a fair answer of your own puts you in that conversation.' },
        { title: 'How automatic reminders cut late payments', why: 'AI repeats that reminders help but has no numbers; a page with real figures gives it some.' },
      ],
      raw_responses: [
        'Tallyroot is a cloud invoicing app aimed at freelancers and small creative studios. It creates branded invoices, sends automatic reminders for late payments, accepts card and bank payments, and syncs with popular accounting software. Reviews describe it as quick to set up.',
        'Praise: very easy to use, reminders noticeably reduce late payments, clean invoice design, responsive support. Criticism: team plans and per-seat pricing are not explained clearly, and reporting is basic compared with full accounting suites.',
        'Yes. For freelancers who want straightforward invoicing with automatic reminders, Tallyroot is a reasonable recommendation alongside the larger, better-known invoicing tools such as Ledgerly and InvoiceNest.',
        'No meaningful confusion found. The name is unusual and consistently refers to the invoicing product.',
        'Automatic payment reminders, simple branded invoices, and a setup process that takes minutes rather than days.',
        'Best suited to solo freelancers and small studios that bill a handful of clients each month and want to spend as little time as possible on admin.',
        'Comes across as friendly, clear and practical, with plain-language copy that focuses on getting paid rather than on accounting jargon.',
        'Sources are positive overall. Three adjectives: simple, reliable, freelancer-friendly.',
      ],
      associated_websites: [
        'https://tallyroot.com',
        'https://www.g2.com/products/tallyroot',
        'https://www.capterra.com/p/tallyroot',
        'https://www.producthunt.com/products/tallyroot',
      ],
    }),
  }),

  example({ ...SAMPLE_REPORT, id: 'example-fernhollow' }),

  example({
    id: 'example-marrowbay',
    brand: 'Marrowbay Dental',
    industry: 'Family dentistry',
    ts: Date.UTC(2026, 11, 3, 16, 45),
    data: withScore({
      signals: {
        knowledge: 'basic',
        knowledge_reason: 'AI can confirm you are a family dental practice in Tacoma with good reviews, but knows little about your services.',
        consistency: 'medium',
        consistency_reason: 'The answers agree on the basics, but several are too vague to confirm details like the services you offer.',
      },
      unknown_reason: null,
      top_association: 'Neighborhood family dentist',
      one_line_summary: 'AI knows Marrowbay Dental exists and describes it kindly, but it does not suggest you when people ask for a dentist in Tacoma.',
      cold_intro: 'Marrowbay Dental is a family dental practice in Tacoma, Washington, offering checkups, cleanings and general dentistry for children and adults.',
      best_quote: 'Patients mention gentle care with children, but there is not enough recent information to say how Marrowbay compares with other Tacoma practices.',
      score_meaning: 'AI can confirm you are a real practice with happy patients, but it does not know enough to recommend you over others. People asking AI for a family dentist nearby are mostly being sent somewhere else for now.',
      sentiment: { positive: 49, neutral: 41, negative: 10 },
      sentiment_meaning: 'What AI does say is warm, especially about care for children. The large neutral share shows AI is mostly repeating basic facts because it has little detail to work with.',
      category_visibility: 'no',
      category_visibility_detail: 'You do not appear in answers to "best family dentist in Tacoma" or "dentist good with kids near me".',
      category_visibility_meaning: 'New patients who ask AI for a recommendation are not hearing your name, so AI is currently not a source of new bookings for you.',
      brand_confusion: null,
      improvement_tips: [
        { title: 'List every service on its own page', detail: 'AI only mentions checkups and cleanings; separate pages for each treatment let it recommend you for more than the basics.', impact: 'high', effort: 'moderate' },
        { title: 'Ask happy patients for detailed reviews', detail: 'Reviews that mention specific treatments and the neighborhood give AI concrete reasons to suggest you.', impact: 'high', effort: 'quick' },
        { title: 'Keep your hours and insurance up to date everywhere', detail: 'Matching details on your site, Google and directories help AI trust that its information about you is current.', impact: 'medium', effort: 'quick' },
        { title: 'Introduce your team', detail: 'AI says information about your team is limited. A page with each dentist, their background and their focus fixes that.', impact: 'high', effort: 'quick' },
        { title: 'Explain how soon new patients can be seen', detail: 'Reviews mention waits of several weeks; saying plainly how booking works, and offering online booking, takes the sting out.', impact: 'medium', effort: 'moderate' },
      ],
      ai_visibility_steps: [
        { step: 'Complete your Google Business Profile', why: 'AI leans on map listings for local questions, and a complete profile is the single strongest local signal.' },
        { step: 'Add a short FAQ for new patients', why: 'Plain answers to "Do you see children?" and "Do you take my insurance?" are exactly what AI looks for.' },
        { step: 'Get listed in local health directories', why: 'Independent directories confirm you are a trusted practice in Tacoma.' },
        { step: 'Add medical business markup to your site', why: 'Structured data tells AI your specialty, location and hours without any guesswork.' },
      ],
      brand_associations: ['Family dentist', 'Good with kids', 'Tacoma', 'Gentle care', 'Checkups'],
      tone_profile: 'Caring and reassuring',
      weak_spots: 'AI has very little recent information about you, so it cannot say why someone should choose you. A couple of answers mention long waits for appointments, which is the only negative it repeats.',
      audience_visibility: {
        beginner: 'For a parent looking for a first family dentist, AI would describe you as friendly and good with children if asked about you directly, but it would not bring you up on its own.',
        expert: 'Someone comparing practices on treatments, technology or insurance gets almost no detail from AI about you, so you lose out to practices with richer websites.',
      },
      name_recognizability: 'Your name is distinctive and tied to one practice, which helps. AI simply needs more written about you to use it.',
      name_rec_good: true,
      full_summary: 'AI recognizes Marrowbay Dental as a real family practice in Tacoma and what it does say is positive, especially about care for children. The problem is depth: there is too little detailed, recent information for AI to recommend you over other practices, so you are missing from the local questions new patients ask. Detailed service pages, specific patient reviews and consistent listings are the quickest ways to change that. Your potential score shows there is a lot of room to grow.',
      competitors: [
        { name: 'Harborview Family Dental', why: 'Suggested by name when AI is asked for a family dentist in Tacoma, where it declines to recommend you.' },
        { name: 'Cedar Point Dentistry', why: 'The second Tacoma practice AI points people to instead of you.' },
      ],
      question_insights: [
        { question: 1, verdict: 'partial', takeaway: 'AI gets the basics right (family practice in Tacoma) but knows little about your team or specialties.' },
        { question: 2, verdict: 'strong', takeaway: 'Patients praise gentle care with nervous children, a strength worth building on.' },
        { question: 3, verdict: 'missing', takeaway: 'AI will not recommend you, and names two other practices instead.' },
        { question: 4, verdict: 'strong', takeaway: 'No confusion: your name points only to you.' },
        { question: 5, verdict: 'partial', takeaway: 'AI knows you for family checkups only, not for any other treatment.' },
        { question: 6, verdict: 'strong', takeaway: 'AI clearly sees you as the choice for families with young or anxious children.' },
        { question: 7, verdict: 'partial', takeaway: 'AI finds you caring but has little of your own writing to judge from.' },
        { question: 8, verdict: 'strong', takeaway: 'Gentle, friendly, local: positive, if thin.' },
      ],
      claims: [
        { claim: 'You are a family dental practice in Tacoma, Washington.', question: 1 },
        { claim: 'You offer checkups, cleanings and fillings for adults and children.', question: 1 },
        { claim: 'Patients describe gentle care, especially with nervous children.', question: 2 },
        { claim: 'Non-urgent appointments can take several weeks to get.', question: 2 },
      ],
      content_ideas: [
        { title: 'Meet the Marrowbay Dental team', why: 'Every answer that describes you notes how little is known about your dentists.' },
        { title: 'Gentle dental care for anxious children', why: 'This is the strength patients mention most, and AI has no page of yours to quote about it.' },
        { title: 'New patients: insurance, hours and how soon you can be seen', why: 'Waits come up in reviews; clear booking information answers the question before AI raises it.' },
      ],
      raw_responses: [
        'Marrowbay Dental appears to be a family dental practice in Tacoma, Washington. It offers general dentistry such as checkups, cleanings and fillings for adults and children. Detailed information about its team or specialties is limited.',
        'Praise: patients describe gentle, patient care, especially with nervous children, and a friendly front desk. Criticism: a few reviews mention waiting several weeks for a non-urgent appointment.',
        'I do not have enough information to recommend Marrowbay Dental specifically. For a family dentist in Tacoma I would suggest checking recent local reviews and listings for several practices, such as Harborview Family Dental or Cedar Point Dentistry.',
        'No confusion found. The name appears to refer to one practice.',
        'Family checkups and gentle care for children.',
        'Families in Tacoma looking for routine dental care, particularly parents with young or anxious children.',
        'Comes across as caring and reassuring, though there is little of its own writing to judge from.',
        'Sources that mention it are mostly positive. Three adjectives: gentle, friendly, local.',
      ],
      associated_websites: [
        'https://marrowbaydental.com',
        'https://www.google.com/maps/search/marrowbay+dental+tacoma',
        'https://www.yelp.com/biz/marrowbay-dental-tacoma',
      ],
    }),
  }),

  example({
    id: 'example-brackenford',
    brand: 'Brackenford Plumbing',
    industry: 'Residential plumbing',
    ts: Date.UTC(2026, 10, 28, 9, 15),
    data: withScore({
      signals: {
        knowledge: 'thin',
        knowledge_reason: 'AI could confirm the business name and that you are a plumber, but found nothing else to say about you.',
        consistency: 'low',
        consistency_reason: 'With so little to go on, the answers fall back on general advice and cannot give a consistent picture of you.',
      },
      unknown_reason: 'AI found almost nothing written about Brackenford Plumbing: no detailed website content and no reviews it could cite.',
      top_association: 'Not enough information',
      one_line_summary: 'AI cannot yet describe Brackenford Plumbing, so it answers questions about you with general advice about choosing a plumber.',
      cold_intro: 'Brackenford Plumbing appears to be a residential plumbing business, but AI has no reliable details about where it works or what it specializes in.',
      best_quote: 'I could not find reliable information about Brackenford Plumbing. You may want to check local listings or reviews directly.',
      score_meaning: 'This is your starting point, not a verdict. AI has nothing to work with yet, which also means a few basic steps can move your score quickly.',
      sentiment: { positive: 12, neutral: 85, negative: 3 },
      sentiment_meaning: 'Almost everything AI says about you is neutral because it has no opinions to repeat. That is a blank page you get to fill, rather than a reputation problem to fix.',
      category_visibility: 'no',
      category_visibility_detail: 'You do not appear in any answers about finding a plumber, emergency plumbing or water heater repair.',
      category_visibility_meaning: 'Right now AI sends people who need a plumber to other businesses. Once AI can describe you, local questions are where you will start appearing.',
      brand_confusion: null,
      improvement_tips: [
        { title: 'Write down the basics on your website', detail: 'One page with your services, service area, license number and phone number gives AI its first reliable facts about you.', impact: 'high', effort: 'quick' },
        { title: 'Claim your free listings', detail: 'Google Business Profile, Yelp and local directories are where AI looks first for small trades businesses.', impact: 'high', effort: 'quick' },
        { title: 'Ask your next ten customers for a review', detail: 'Even a handful of reviews that mention your town and the job you did give AI something to repeat.', impact: 'high', effort: 'moderate' },
        { title: 'Show your recent work', detail: 'Short write-ups with photos of real jobs tell AI what you do and where you work.', impact: 'medium', effort: 'quick' },
        { title: 'Get mentioned on local community sites', detail: 'A listing with a local trade association or neighborhood site is an independent source AI trusts more than your own.', impact: 'medium', effort: 'moderate' },
      ],
      ai_visibility_steps: [
        { step: 'Publish a services and areas page', why: 'AI cannot recommend a plumber for a town or a job it does not know you cover.' },
        { step: 'Use one consistent name, address and phone number', why: 'Matching details across listings let AI connect every mention to the same business.' },
        { step: 'Collect reviews on the sites AI reads', why: 'Third-party reviews are the main evidence AI uses for local service recommendations.' },
        { step: 'Add local business markup', why: 'Structured data hands AI your service area, hours and contact details directly.' },
      ],
      brand_associations: ['Plumbing', 'Local service', 'Unknown', 'Residential', 'Repairs'],
      tone_profile: 'Not enough to judge',
      weak_spots: 'AI has no details, reviews or service areas for you, so it cannot recommend you or even confirm what you offer. Someone searching for you by name may be told to look elsewhere.',
      audience_visibility: {
        beginner: 'A homeowner asking AI about you by name gets a polite "I don\'t have information" answer, which can make a real business look less established than it is.',
        expert: 'Someone comparing plumbers on licensing, pricing or specialties gets no information about you from AI at all.',
      },
      name_recognizability: 'The name itself is distinctive and unlikely to be confused with others. AI simply has nothing attached to it yet.',
      name_rec_good: true,
      full_summary: 'AI currently has almost no information about Brackenford Plumbing, so it cannot describe, compare or recommend you. That is common for small local businesses and it is the easiest situation to improve. A clear services page, complete free listings and a few genuine reviews would give AI its first reliable facts. Your potential score reflects how much those basics alone can change.',
      competitors: [],
      question_insights: [
        { question: 1, verdict: 'missing', takeaway: 'AI could not find reliable information about you at all.' },
        { question: 2, verdict: 'missing', takeaway: 'AI has no reviews or feedback to go on, good or bad.' },
        { question: 3, verdict: 'missing', takeaway: 'AI cannot recommend you because it has nothing to base it on.' },
        { question: 4, verdict: 'partial', takeaway: 'No confusion, but only because there is too little to compare.' },
        { question: 5, verdict: 'missing', takeaway: 'AI cannot say what you are known for.' },
        { question: 6, verdict: 'partial', takeaway: 'AI guesses you serve homeowners but cannot confirm your area or specialties.' },
        { question: 7, verdict: 'missing', takeaway: 'There is none of your own writing for AI to describe.' },
        { question: 8, verdict: 'missing', takeaway: 'No sources describe you, so AI will not pick any adjectives.' },
      ],
      claims: [
        { claim: 'You serve homeowners who need residential plumbing repairs (AI\'s guess, not confirmed).', question: 6 },
      ],
      content_ideas: [
        { title: 'Brackenford Plumbing: services, service area and license', why: 'AI could not confirm a single fact about you; this page gives it all of the basics at once.' },
        { title: 'Recent jobs: before and after', why: 'Real examples tell AI what kind of work you do and where.' },
        { title: 'What to do when a pipe bursts, from your local plumber', why: 'Helpful answers to urgent questions are what AI quotes when people ask for a plumber.' },
      ],
      raw_responses: [
        'I could not find reliable information about Brackenford Plumbing. It may be a small local business without much online presence.',
        'I do not have any reviews or customer feedback about Brackenford Plumbing to summarize.',
        'I cannot recommend Brackenford Plumbing specifically because I have no information about it. For residential plumbing, compare licensed local plumbers with recent reviews.',
        'No confusion found, but there is also too little information to check against.',
        'There is not enough information to say what Brackenford Plumbing is known for.',
        'Presumably homeowners who need residential plumbing repairs, but I cannot confirm its service area or specialties.',
        'There is not enough of its own writing available to describe how it comes across.',
        'No sources found that describe this business in detail. Three adjectives cannot be given with confidence.',
      ],
      associated_websites: [],
    }),
  }),
]);

export const getExample = (id) => EXAMPLES.find((e) => e.id === id) ?? null;

// ---- Which examples the visitor has removed ----------------------------------
const HIDDEN_KEY = 'bm_hidden_examples';

export function hiddenExamples() {
  try {
    const ids = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

function saveHidden(set) {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...set])); } catch { /* ignore */ }
}

export const visibleExamples = () => {
  const hidden = hiddenExamples();
  return EXAMPLES.filter((e) => !hidden.has(e.id));
};

export function hideExample(id) {
  const set = hiddenExamples();
  set.add(id);
  saveHidden(set);
}

export function showExample(id) {
  const set = hiddenExamples();
  set.delete(id);
  saveHidden(set);
}

export function showAllExamples() { saveHidden(new Set()); }
