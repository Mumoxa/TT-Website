import test from 'node:test';
import assert from 'node:assert/strict';
import { prepForSlug, PREP_MODULES, recapWordCount, matchesSectionTitle, recapSections } from '../src/assessments/prep/index.js';
import { AP_PREP } from '../src/assessments/prep/ap.js';
import { AR_PREP } from '../src/assessments/prep/ar.js';
import { HR_PREP } from '../src/assessments/prep/hr.js';

const BANNED = /\b(decid\w*|pass(es|ed)?|fail\w*|rank\w*|shortlist\w*|influenc\w*)\b/i;

const LIVE_TITLES = {
  ap: ['1. Debits, credits and ledger mechanics', '2. Invoices, VAT and accruals', '3. Payment controls and fraud prevention', '4. Group companies', '5. Practical: supplier statement reconciliation', '6. Practical: aged creditors, accruals and VAT'],
  ar: ['1. Debits, credits and the debtors ledger', '2. Invoicing, VAT and cut-off', '3. Credit control and fraud prevention', '4. Bad debts and the debtors control account', '5. Practical: receipts and the customer account', '6. Practical: age analysis and collections'],
  hr: ['1 · Employee records', '2 · Workplace judgement', '3 · Leave rules', '4 · Written email', '5 · Payroll worksheet'],
};

test('prepForSlug maps slugs to families and leaves other assessments without prep', () => {
  for (const slug of ['ap-clerk-v1', 'ap-clerk-v2', '', undefined]) assert.equal(prepForSlug(slug), AP_PREP, String(slug));
  assert.equal(prepForSlug('ar-clerk-v1'), AR_PREP);
  assert.equal(prepForSlug('hr-assistant-v1'), HR_PREP);
  for (const slug of ['workplace-personality-profile', 'bookkeeping-to-trial-balance', 'synthetic-x', 42]) assert.equal(prepForSlug(slug), null, String(slug));
});

for (const prep of PREP_MODULES) {
  test(`${prep.family} prep stays within its budget and shape`, () => {
    assert.equal(prep.status, 'draft');
    assert.equal(prep.minutes, 5);
    assert.ok(recapWordCount(prep) <= 650, `recap is ${recapWordCount(prep)} words`);
    assert.ok(Array.isArray(prep.standardFigures) && prep.standardFigures.length);
    assert.doesNotMatch(prep.notice, BANNED);
    assert.match(prep.notice, /recorded/);
    for (const section of prep.sections) {
      assert.ok(section.brushUp.length >= 2 && section.brushUp.length <= 4, section.expectedTitle);
      assert.ok(!section.method || section.method.length <= 6, section.expectedTitle);
      if (section.method) assert.ok(section.practical, 'methods belong to practical sections');
    }
    const items = prep.practice.items;
    assert.ok(items.length >= 5 && items.length <= 6);
    assert.equal(new Set(items.map(item => item.id)).size, items.length);
    const practical = new Set(prep.sections.filter(section => section.practical).map(section => section.number));
    assert.ok(items.filter(item => practical.has(item.sectionNumber)).length * 2 >= items.length, 'at least half practical');
    for (const item of items) {
      assert.ok(item.explanation && item.explanation.length > 10, item.id);
      assert.ok(prep.sections.some(section => section.number === item.sectionNumber), item.id);
      assert.ok(['single', 'multi', 'cell'].includes(item.type), item.id);
      if (item.type === 'cell') assert.equal(typeof item.answer, 'number', item.id);
      else {
        assert.ok(item.answer.every(id => item.options.some(option => option.id === id)), item.id);
        if (item.type === 'single') assert.equal(item.answer.length, 1, item.id); else assert.ok(item.answer.length > 1, item.id);
      }
    }
    if (items.some(item => item.usesDoc)) assert.ok(prep.practice.rows.length >= 2 && prep.practice.docHeaders.length === 2);
  });

  test(`${prep.family} prep matches every live section title`, () => {
    const sections = recapSections(prep, LIVE_TITLES[prep.family]);
    assert.equal(sections.length, LIVE_TITLES[prep.family].length);
    assert.deepEqual(sections.map(section => section.number), LIVE_TITLES[prep.family].map((_, index) => index + 1));
  });
}

test('section titles match across prefix styles and case', () => {
  assert.ok(matchesSectionTitle('1 · Employee records', 'Employee records'));
  assert.ok(matchesSectionTitle('5. Practical: supplier statement reconciliation', 'Practical: supplier statement reconciliation'));
  assert.ok(matchesSectionTitle('  leave   RULES ', 'Leave rules'));
  assert.ok(!matchesSectionTitle('', 'Leave rules'));
  assert.ok(!matchesSectionTitle('Leave and absence', 'Leave rules'));
});

test('recapSections skips a renamed section and keeps the others, in live order', () => {
  const live = ['1 · Employee records', '2 · Something new', '3 · Leave rules'];
  const sections = recapSections(HR_PREP, live);
  assert.deepEqual(sections.map(section => [section.number, section.title]), [[1, 'Employee records'], [3, 'Leave rules']]);
  assert.deepEqual(recapSections(HR_PREP, undefined), []);
  assert.deepEqual(recapSections(null, live), []);
});
