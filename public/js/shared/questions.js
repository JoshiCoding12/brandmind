// The eight questions BrandMind asks. Four use live web search, four test what
// the model already knows. Shared by the browser (progress list, raw answers)
// and the Netlify Function (which builds the real prompts), so they always agree.
// Brand and industry must already be validated with shared/validate.js.

export const QUESTIONS = [
  {
    kind: 'search',
    label: (b) => `What does AI know about ${b}?`,
    prompt: (b, ind) => `What do you know about the company "${b}" in the ${ind} industry? Describe what it does, who uses it, and any notable reputation it has.`,
  },
  {
    kind: 'search',
    label: () => 'What do people praise or criticize?',
    prompt: (b) => `What are the most common opinions, criticisms, or praise about "${b}"? Include both positive and negative perspectives you've seen.`,
  },
  {
    kind: 'search',
    label: (b, ind) => `Would AI recommend ${b} in ${ind}?`,
    prompt: (b, ind) => `If someone asked you to recommend a ${ind} company, would you mention "${b}"? Why or why not? Be direct.`,
  },
  {
    kind: 'search',
    label: (b) => `Is ${b} confused with other brands?`,
    prompt: (b) => `Is the brand name "${b}" ever confused with any other companies, products, or brands? If so, which ones?`,
  },
  {
    kind: 'model',
    label: (b) => `What is ${b} best known for?`,
    prompt: (b, ind) => `What is "${b}" best known for in the ${ind} space? Describe its identity in 3-5 words or phrases.`,
  },
  {
    kind: 'model',
    label: (b) => `Who is ${b} best suited for?`,
    prompt: (b, ind) => `What type of customer or user is "${b}" best suited for in ${ind}? Describe the ideal customer.`,
  },
  {
    kind: 'model',
    label: (b) => `How does ${b} come across?`,
    prompt: (b) => `How would you describe the personality, tone, and communication style of "${b}" as a company?`,
  },
  {
    kind: 'model',
    label: (b) => `How do AI's sources portray ${b}?`,
    prompt: (b) => `On a scale from very positive to very negative, how does AI training data generally portray "${b}"? Name exactly 3 adjectives that capture the overall sentiment.`,
  },
];

export const KIND_LABEL = { search: 'Web search', model: 'Model knowledge' };

export function buildQuestions(brand, industry) {
  const ind = industry || 'general business';
  return QUESTIONS.map((q, i) => ({
    index: i,
    kind: q.kind,
    label: q.label(brand, ind),
    prompt: q.prompt(brand, ind),
  }));
}
