import {test} from 'node:test';
import assert from 'node:assert/strict';
import {candidateResult} from '../functions/lib/candidate-results.js';
import {publicBattery} from '../functions/lib/battery.js';
import {SYNTHETIC_BATTERY} from './fixtures/synthetic-battery.mjs';

test('candidates see each section\'s marks, so 20/25 + 25 + 20 + 15 + 15 visibly reconciles to 95', () => {
  const sections = [['1 · Employee records', 20, 25], ['2 · Workplace judgement', 25, 25], ['3 · Leave rules', 20, 20], ['4 · Written email', 15, 15], ['5 · Payroll worksheet', 15, 15]]
    .map(([title, earned, cap]) => ({title, earned, max: cap, cap, percent: earned / cap * 100}));
  const result = candidateResult({overall_score: 95, knowledge_score: 0, reconciliation_score: 0, breakdown_json: JSON.stringify({sections})});
  assert.deepEqual(result.sections.map(s => [s.marks, s.out_of]), [[20, 25], [25, 25], [20, 20], [15, 15], [15, 15]]);
  assert.equal(result.sections.reduce((sum, s) => sum + s.marks, 0), result.overall_score);
});

test('the candidate payload carries a section\'s total marks but never item weights or keys', () => {
  const payload = structuredClone(SYNTHETIC_BATTERY);
  payload.sections[0].cap = 25; delete payload.sections[1].cap;
  const pub = publicBattery(payload);
  assert.equal(pub.sections[0].points, 25);
  assert.equal('points' in pub.sections[1], false); // no declared cap, nothing shown
  assert.doesNotMatch(JSON.stringify(pub.sections[0].items), /points|answer/);
});
