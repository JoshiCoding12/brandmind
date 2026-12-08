// The score rubric: fixed points, explainable, and identical everywhere it runs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUBRIC, scoreReport, withScore } from '../public/js/shared/score.js';
import { EXAMPLES } from '../public/js/data/examples.js';
import { SAMPLE_REPORT } from '../public/js/data/sample-report.js';

const report = ({ signals, ...rest } = {}) => ({
  category_visibility: 'sometimes',
  sentiment: { positive: 50, neutral: 50, negative: 0 },
  associated_websites: [],
  brand_confusion: null,
  ...rest,
  signals: { knowledge: 'basic', consistency: 'medium', ...signals },
});

test('the five signals are worth exactly 100 points', () => {
  assert.equal(Object.values(RUBRIC).reduce((sum, r) => sum + r.max, 0), 100);
});

test('the best possible report scores 100, the worst scores 0', () => {
  const best = scoreReport(report({
    signals: { knowledge: 'detailed', consistency: 'high' },
    category_visibility: 'yes',
    sentiment: { positive: 100, neutral: 0, negative: 0 },
    associated_websites: ['https://a.example', 'https://b.example', 'https://c.example', 'https://d.example', 'https://e.example'],
  }));
  assert.equal(best.score, 100);
  assert.equal(best.potential, 100);

  const worst = scoreReport(report({
    signals: { knowledge: 'none', consistency: 'low' },
    category_visibility: 'no',
    sentiment: { positive: 0, neutral: 0, negative: 100 },
    brand_confusion: 'Another Brand',
  }));
  assert.equal(worst.score, 0, 'the confusion penalty never takes a signal below zero');
  assert.equal(worst.isUnknown, true);
  assert.equal(worst.potential, 50);
});

test('every part stays within its maximum and the parts add up to the score', () => {
  for (const knowledge of ['none', 'thin', 'basic', 'detailed']) {
    for (const consistency of ['low', 'medium', 'high']) {
      const result = scoreReport(report({ signals: { knowledge, consistency }, brand_confusion: 'Other Co' }));
      for (const p of result.parts) assert.ok(p.points >= 0 && p.points <= p.max, `${p.key}: ${p.points}/${p.max}`);
      assert.equal(result.parts.reduce((sum, p) => sum + p.points, 0), result.score);
      assert.ok(result.potential >= result.score && result.potential <= 100);
    }
  }
});

test('the same signals always give the same score', () => {
  const data = report({ associated_websites: ['https://a.example'] });
  assert.deepEqual(scoreReport(data), scoreReport(structuredClone(data)));
});

test('websites are counted by distinct domain', () => {
  const sources = (urls) => scoreReport(report({ associated_websites: urls })).parts.find((p) => p.key === 'sources').points;
  assert.equal(sources([]), 0);
  assert.equal(sources(['https://a.example/1', 'https://www.a.example/2']), 3);
  assert.equal(sources(['https://a.example', 'https://b.example', 'javascript:alert(1)']), 5);
});

test('being confused with another brand costs clarity points, and the reason is shown', () => {
  const clear = scoreReport(report({ signals: { knowledge: 'basic', consistency: 'high' } }));
  const confused = scoreReport(report({ signals: { knowledge: 'basic', consistency: 'high' }, brand_confusion: 'Fernholm Café' }));
  assert.equal(clear.score - confused.score, RUBRIC.clarity.confusionPenalty);
  assert.match(confused.parts.find((p) => p.key === 'clarity').summary, /confuses you/);
});

test('reports saved before the rubric keep their original score', () => {
  const old = { visibility_score: 61, potential_score: 80, category_visibility: 'yes' };
  assert.equal(scoreReport(old), null);
  assert.equal(withScore(old), old);
  assert.equal(scoreReport({ ...old, signals: { knowledge: 'lots', consistency: 'high' } }), null);
});

test('the example reports are scored by the same rubric', () => {
  const expected = {
    'example-tallyroot': [94, 97, false],
    'example-fernhollow': [64, 82, false],
    'example-marrowbay': [46, 73, false],
    'example-brackenford': [14, 57, true],
  };
  for (const e of EXAMPLES) {
    const result = scoreReport(e.data);
    assert.ok(result, `${e.id} has signals`);
    assert.deepEqual([e.data.visibility_score, e.data.potential_score, e.data.is_unknown], expected[e.id], e.id);
    assert.equal(result.score, e.data.visibility_score);
  }
  // The landing page, the OG image and the sample report all show 64.
  assert.equal(SAMPLE_REPORT.data.visibility_score, 64);
});
