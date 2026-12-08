// Example reports shown in Saved reports so a first-time visitor can see how
// the library works before running a scan. Both brands are FICTIONAL, use
// the exact data shape a real scan produces, and are always labelled as
// examples. Visitors can remove them (and bring them back); nothing about them
// is stored except which ones are hidden.

import { SAMPLE_REPORT } from './sample-report.js';
import { withScore } from '../shared/score.js';

const example = (record) => Object.freeze({ ...record, example: true, sample: true, unlocked: true });

export const EXAMPLES = Object.freeze([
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
        { step: 'Ask your web developer to label your practice details', why: 'A few hidden labels on your website spell out your specialty, location and hours, so AI does not have to guess them.' },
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
