import test from 'node:test';
import assert from 'node:assert/strict';
import { assertPrepIsolation } from '../functions/lib/practice-isolation.js';
import { PREP_MODULES } from '../src/assessments/prep/index.js';
import { AP_PREP } from '../src/assessments/prep/ap.js';
import { SYNTHETIC_BATTERY, SYNTHETIC_BATTERY_KEY } from './fixtures/synthetic-battery.mjs';

const clone = value => structuredClone(value);
const withPrep = (prep, change) => { const copy = clone(prep); change(copy); return copy; };
const OVERLAP = /Preparation content overlaps the published battery\.$/;

test('every prep module passes against an unrelated battery', () => {
  for (const prep of PREP_MODULES) assert.equal(assertPrepIsolation(SYNTHETIC_BATTERY, SYNTHETIC_BATTERY_KEY, prep), true, prep.family);
  assert.equal(assertPrepIsolation(SYNTHETIC_BATTERY, SYNTHETIC_BATTERY_KEY, null), true);
});

test('a live answer written as a string number collides with a spaced prep figure', () => {
  const key = clone(SYNTHETIC_BATTERY_KEY); key.items.r1.answer = '1150.00';
  const prep = withPrep(AP_PREP, copy => { copy.practice.items[0].explanation = 'Worked total: 1 150 in all.'; });
  assert.throws(() => assertPrepIsolation(SYNTHETIC_BATTERY, key, prep), OVERLAP);
  assert.equal(assertPrepIsolation(SYNTHETIC_BATTERY, key, AP_PREP), true);
});

test('a number in the recap that equals a live answer collides, unless it is a standard figure or below 10', () => {
  const key = clone(SYNTHETIC_BATTERY_KEY); key.items.r1.answer = 4321;
  assert.throws(() => assertPrepIsolation(SYNTHETIC_BATTERY, key, withPrep(AP_PREP, copy => { copy.sections[0].notes += ' For example 4 321.00.'; })), OVERLAP);
  key.items.r1.answer = 15;
  assert.equal(assertPrepIsolation(SYNTHETIC_BATTERY, key, AP_PREP), true, '15 is a standard figure');
  key.items.r1.answer = 9;
  assert.equal(assertPrepIsolation(SYNTHETIC_BATTERY, key, withPrep(AP_PREP, copy => { copy.sections[0].notes += ' 9 lines.'; })), true);
});

test('a live document code in prep text collides', () => {
  const battery = clone(SYNTHETIC_BATTERY); battery.workbook.source.A2 = 'ZZ-4411';
  assert.throws(() => assertPrepIsolation(battery, SYNTHETIC_BATTERY_KEY, withPrep(AP_PREP, copy => { copy.sections[4].notes += ' See ZZ-4411.'; })), OVERLAP);
});

test('a live proper name in the practice scenario collides', () => {
  const battery = clone(SYNTHETIC_BATTERY); battery.sections[1].items[0].prompt = 'Using the Fynbos Stationers statement, total B2:B4.';
  assert.throws(() => assertPrepIsolation(battery, SYNTHETIC_BATTERY_KEY, AP_PREP), OVERLAP);
});

test('a live prompt reused verbatim as a prep practice prompt collides', () => {
  const battery = clone(SYNTHETIC_BATTERY); battery.sections[0].items[0].prompt = AP_PREP.practice.items[1].prompt;
  assert.throws(() => assertPrepIsolation(battery, SYNTHETIC_BATTERY_KEY, AP_PREP), OVERLAP);
});

test('the error never carries prep or battery content', () => {
  const battery = clone(SYNTHETIC_BATTERY); battery.workbook.source.A2 = 'ZZ-4411';
  try { assertPrepIsolation(battery, SYNTHETIC_BATTERY_KEY, withPrep(AP_PREP, copy => { copy.notice += ' ZZ-4411'; })); assert.fail('expected overlap'); }
  catch (error) { assert.doesNotMatch(error.message, /ZZ|Fynbos|4411|Synthetic/); }
});
