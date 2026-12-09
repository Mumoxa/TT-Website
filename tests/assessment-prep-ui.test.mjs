import test from 'node:test';
import assert from 'node:assert/strict';
import { prepFeedback, formatRand } from '../src/assessments/prep-feedback.js';
import { AP_PREP } from '../src/assessments/prep/ap.js';
import { readFileSync } from 'node:fs';

const cell = { id: 'x', type: 'cell', answer: 1150, explanation: 'Because.' };

test('typed practice amounts are read in South African formats', () => {
  for (const typed of ['R 1 150,00', '1150', '1,150.00', 'R1150', '1 150.00']) assert.equal(prepFeedback(cell, typed).correct, true, typed);
  for (const typed of ['1105', '', 'abc', undefined]) assert.equal(prepFeedback(cell, typed).correct, false, String(typed));
  assert.equal(prepFeedback(cell, '1105').answer, '1 150.00');
  assert.equal(prepFeedback(cell, '1105').explanation, 'Because.');
});

test('choice feedback needs the exact set and always explains', () => {
  const multi = AP_PREP.practice.items.find(item => item.type === 'multi');
  assert.equal(prepFeedback(multi, ['o1', 'o2']).correct, true);
  assert.equal(prepFeedback(multi, ['o2', 'o1']).correct, true);
  assert.equal(prepFeedback(multi, ['o1']).correct, false);
  assert.equal(prepFeedback(multi, ['o1', 'o2', 'o3']).correct, false);
  assert.equal(prepFeedback(multi, ['o1', 'o1']).correct, false);
  assert.equal(prepFeedback(multi, ['o1']).explanation, multi.explanation);
  const single = AP_PREP.practice.items.find(item => item.type === 'single');
  assert.equal(prepFeedback(single, single.answer[0]).correct, true);
  assert.equal(prepFeedback(single, undefined).correct, false);
});

test('rand amounts are shown with spaced thousands and cents', () => {
  assert.equal(formatRand(17570), '17 570.00');
  assert.equal(formatRand(65.5), '65.50');
  assert.equal(formatRand(13415.6), '13 415.60');
});

test('every practice answer in the modules is accepted by its own feedback', async () => {
  const { PREP_MODULES } = await import('../src/assessments/prep/index.js');
  for (const prep of PREP_MODULES) for (const item of prep.practice.items) {
    const response = item.type === 'cell' ? formatRand(item.answer) : item.type === 'single' ? item.answer[0] : item.answer;
    assert.equal(prepFeedback(item, response).correct, true, item.id);
  }
});

test('prep is shown only with the server flag and the old practice stays the fallback', () => {
  const app = readFileSync(new URL('../src/assessments/AssessmentApp.jsx', import.meta.url), 'utf8');
  assert.match(app, /prepFlag=prepAvailable\|\|catalogue\.assessments\.find\(item=>item\.slug===slug\)\?\.prep_available===true/);
  assert.match(app, /<AssessmentPractice practice=\{practiceForSlug\(slug\)\}/);
  const candidate = readFileSync(new URL('../src/assessments/CandidateAssessment.jsx', import.meta.url), 'utf8');
  assert.match(candidate, /prepAvailable=\{catalogItem\?\.prep_available === true\}/);
});
