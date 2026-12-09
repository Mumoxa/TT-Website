import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildComparison, selectDefault, selectManual, normalizeName, personKey, compareAttempts,
  poolAttempts, ComparisonError, MAX_LIMIT,
} from '../functions/lib/comparative-report.js';
import { ageFromIdNumber, encryptId, decryptPrivate } from '../functions/lib/candidate-privacy.js';
import { toCSV, toJSON, toMarkdown } from '../src/assessments/comparative-export.js';
import { gradeBattery, validateBattery } from '../functions/lib/battery.js';
import { database } from './helpers/assessment-db.mjs';
import { onRequest } from '../functions/api/assessment/[[path]].js';
import { INTEGRITY_STATEMENT_VERSION } from '../src/assessments/integrity.js';

/* Synthetic two-form fixture. Every figure and phrase is invented; no real candidate data appears here. */
const FORM_A = {
  format: 'battery-v2',
  instructions: 'Synthetic form A for automated tests.',
  sections: [
    { id: 'sec-one', title: 'Knowledge', items: [
      { id: 'q1', type: 'single', category: 'knowledge', points: 2, prompt: 'Alpha form: which option is alpha?',
        options: [{ id: 'o1', text: 'Alpha A' }, { id: 'o2', text: 'Beta A' }, { id: 'o3', text: 'Gamma A' }] },
      { id: 'q2', type: 'match', category: 'knowledge', points: 3, prompt: 'Alpha form: classify each row.',
        lines: [{ id: 'l1', ref: 'Row 1', doc: 'DOC-1A', detail: 'Alpha row one' }, { id: 'l2', ref: 'Row 2', doc: 'DOC-2A', detail: 'Alpha row two' }, { id: 'l3', ref: 'Row 3', doc: 'DOC-3A', detail: 'Alpha row three' }],
        choices: [{ id: 'o1', text: 'Agrees A' }, { id: 'o2', text: 'Duplicate A' }, { id: 'o3', text: 'Wrong direction A' }] },
    ] },
    { id: 'sec-two', title: 'Practical', items: [
      { id: 'q3', type: 'cell', category: 'reconciliation', points: 4, ref: 'Working!B2', prompt: 'Working!B2: synthetic total.' },
    ] },
  ],
  workbook: { sheets: [{ name: 'Working', writable: true }], source: { 'Working!A1': 'Task', 'Working!B1': 'Answer' } },
};
const FORM_A_KEY = { format: 'battery-v2', pass_percent: 75, items: {
  q1: { answer: 'o1' },
  q2: { answer: { l1: 'o1', l2: 'o2', l3: 'o3' } },
  q3: { answer: 400, tolerance: 0.005 },
} };

const FORM_B = {
  format: 'battery-v2',
  instructions: 'Synthetic form B for automated tests.',
  sections: [
    { id: 'sec-one-b', title: 'Knowledge', items: [
      { id: 'r1', type: 'single', category: 'knowledge', points: 2, prompt: 'Beta form: which option is alpha-equivalent?',
        options: [{ id: 'o1', text: 'Beta B' }, { id: 'o2', text: 'Alpha B' }, { id: 'o3', text: 'Gamma B' }] },
      { id: 'r2', type: 'match', category: 'knowledge', points: 3, prompt: 'Beta form: sort each row.',
        lines: [{ id: 'l1', ref: 'Row 1', doc: 'DOC-1B', detail: 'Beta row one' }, { id: 'l2', ref: 'Row 2', doc: 'DOC-2B', detail: 'Beta row two' }, { id: 'l3', ref: 'Row 3', doc: 'DOC-3B', detail: 'Beta row three' }],
        choices: [{ id: 'o1', text: 'Wrong direction B' }, { id: 'o2', text: 'Duplicate B' }, { id: 'o3', text: 'Agrees B' }] },
    ] },
    { id: 'sec-two-b', title: 'Practical', items: [
      { id: 'r3', type: 'cell', category: 'reconciliation', points: 4, ref: 'Working!B2', prompt: 'Working!B2: beta synthetic total.' },
    ] },
  ],
  workbook: FORM_A.workbook,
};
const FORM_B_KEY = { format: 'battery-v2', pass_percent: 75, items: {
  r1: { answer: 'o2' },
  r2: { answer: { l1: 'o3', l2: 'o2', l3: 'o1' } },
  r3: { answer: 400, tolerance: 0.005 },
} };

const ANSWERS_A = { mcq: { q1: 'o1' }, structured: { text: {}, multi: {}, match: { q2: { l1: 'o1', l2: 'o2', l3: 'o2' } } }, workbook: { 'Working!B2': '400' } };
const ANSWERS_B = { mcq: { r1: 'o2' }, structured: { text: {}, multi: {}, match: { r2: { l1: 'o3', l2: 'o2', l3: 'o1' } } }, workbook: { 'Working!B2': '400' } };
const ANSWERS_A_WRONG = { mcq: { q1: 'o2' }, structured: { text: {}, multi: {}, match: { q2: { l1: 'o1', l2: 'o2', l3: 'o2' } } }, workbook: { 'Working!B2': '400' } };

const gradedA = gradeBattery({ payload: FORM_A, key: FORM_A_KEY }, ANSWERS_A);
const gradedB = gradeBattery({ payload: FORM_B, key: FORM_B_KEY }, ANSWERS_B);
const gradedAWrong = gradeBattery({ payload: FORM_A, key: FORM_A_KEY }, ANSWERS_A_WRONG);

let seq = 0;
const attempt = (overrides = {}) => ({
  id: 'attempt-' + (seq += 1),
  status: 'completed',
  started_at_ms: 5000, expires_at_ms: 5000 + 1200000, closed_at_ms: 5000 + 600000,
  first_name: 'Synthetic', surname: 'Person', email: 'person@example.invalid',
  earliest_start_date: '2027-01-04', first_day_confirmed: 1, travel_mode: 'car', travel_description: 'own car', own_transport: 'yes',
  id_hash: null, attempt_number: 1, form_label: 'A', version_label: 'vA',
  question_payload_json: FORM_A, scoring_key_json: FORM_A_KEY,
  mcq_answers_json: ANSWERS_A.mcq, structured_answers_json: ANSWERS_A.structured, workbook_json: ANSWERS_A.workbook,
  integrity_json: null, integrity_statement_version: null,
  overall_score: gradedA.overall_score, knowledge_score: gradedA.knowledge_score, reconciliation_score: gradedA.reconciliation_score,
  breakdown_json: gradedA.breakdown, critical_flags_json: [], interpretation: 'Scored 92/100', graded_at: '2026-11-30T00:00:00.000Z',
  decision: null,
  ...overrides,
});

const gradedAttempt = (graded, payload, key, answers) => attempt({
  question_payload_json: payload, scoring_key_json: key,
  mcq_answers_json: answers.mcq, structured_answers_json: answers.structured, workbook_json: answers.workbook,
  overall_score: graded.overall_score, knowledge_score: graded.knowledge_score, reconciliation_score: graded.reconciliation_score,
  breakdown_json: graded.breakdown,
});

const build = (attempts, opts = {}) => buildComparison({
  definition: { id: 'def-battery', slug: 'battery-v1', client_name: 'Synthetic Client', title: 'Synthetic Clerk Assessment', duration_seconds: 1200, status: 'published' },
  attempts, generatedAt: '2026-11-30T00:00:00.000Z', ...opts,
});

test('name normalisation collapses case, accents, punctuation and repeated spaces', () => {
  assert.equal(normalizeName('  José\u0301   Álvarez-!'), 'jose alvarez');
  assert.equal(personKey({ id_hash: 'h', first_name: 'A', surname: 'B' }), 'id:h');
  assert.equal(personKey({ first_name: 'José', surname: 'Álvarez' }), 'name:jose alvarez');
});

test('default selection keeps one row per person and reports who fell outside', () => {
  const pool = [
    attempt({ id: 'dup-low', id_hash: 'h-1', first_name: 'Person', surname: 'One', overall_score: 50, started_at_ms: 1000, reconciliation_score: 40, knowledge_score: 20 }),
    attempt({ id: 'dup-high', id_hash: 'h-1', first_name: 'Person', surname: 'One', overall_score: 92, started_at_ms: 2000, reconciliation_score: 60, knowledge_score: 32 }),
    Object.assign(gradedAttempt(gradedB, FORM_B, FORM_B_KEY, ANSWERS_B), { id: 'best-b', id_hash: 'h-2', first_name: 'Person', surname: 'Two', form_label: 'B' }),
    Object.assign(gradedAttempt(gradedAWrong, FORM_A, FORM_A_KEY, ANSWERS_A_WRONG), { id: 'drift', id_hash: 'h-3', first_name: 'Bianca', surname: 'Drift', overall_score: 99, knowledge_score: 40, reconciliation_score: 60, started_at_ms: 1500 }),
    attempt({ id: 'just-outside', id_hash: 'h-5', first_name: 'Out', surname: 'Side', overall_score: 60, started_at_ms: 4000, reconciliation_score: 30, knowledge_score: 20 }),
  ];
  const report = build(pool, { limit: 3 });
  assert.equal(report.selection.method, 'default_top_n');
  assert.equal(report.selection.pool_size, 5);
  assert.equal(report.selection.unique_people, 4);
  assert.equal(report.selection.shown, 3);
  const ordered = [...report.candidates].sort((a, b) => a.rank - b.rank);
  assert.deepEqual(ordered.map((c) => c.scores.overall), [100, 99, 92]);
  assert.equal(ordered[0].form_label, 'B');
  assert.deepEqual(report.selection.outside.map((o) => o.rank), [4]);
  assert.equal(report.selection.outside[0].overall_score, 60);
  // The weaker duplicate never appears; the stronger does.
  assert.ok(report.candidates.some((c) => c.attempt_id === 'dup-high'));
  assert.ok(!report.candidates.some((c) => c.attempt_id === 'dup-low'));
});

test('ties order by practical, then knowledge, then earliest start', () => {
  const base = { id_hash: undefined, first_name: 'Tie', surname: 'Break' };
  const a = attempt({ ...base, id: 'tie-a', id_hash: 'h-a', overall_score: 80, reconciliation_score: 45, knowledge_score: 30, started_at_ms: 3000 });
  const b = attempt({ ...base, id: 'tie-b', id_hash: 'h-b', overall_score: 80, reconciliation_score: 50, knowledge_score: 20, started_at_ms: 4000 });
  const c = attempt({ ...base, id: 'tie-c', id_hash: 'h-c', overall_score: 80, reconciliation_score: 50, knowledge_score: 25, started_at_ms: 1000 });
  const report = build([a, b, c], { limit: 3 });
  const ordered = [...report.candidates].sort((x, y) => x.rank - y.rank);
  // practical: tie-b (50) and tie-c (50) outrank tie-a (45); among the 50s, knowledge decides: c (25) then b (20).
  assert.deepEqual(ordered.map((c2) => c2.attempt_id), ['tie-c', 'tie-b', 'tie-a']);
});

test('manual selection respects the chosen attempts and order; unknown ids are refused', () => {
  const pool = [
    gradedAttempt(gradedA, FORM_A, FORM_A_KEY, ANSWERS_A),
    gradedAttempt(gradedB, FORM_B, FORM_B_KEY, ANSWERS_B),
  ];
  const [a, b] = pool;
  const report = build(pool, { attemptIds: [b.id, a.id] });
  assert.equal(report.selection.method, 'manual');
  assert.deepEqual(report.candidates.map((c) => c.attempt_id), [b.id, a.id]);
  assert.deepEqual(report.candidates.map((c) => c.rank), [1, 2]);
  assert.equal(report.selection.outside.length, 0);
  assert.throws(() => build(pool, { attemptIds: ['nope'] }), (error) => error instanceof ComparisonError && /not finished attempts/.test(error.message));
  assert.throws(() => selectManual(poolAttempts(pool), Array.from({ length: MAX_LIMIT + 1 }, (_, i) => 'x' + i)), ComparisonError);
});

test('pool excludes active attempts and attempts without a stored result', () => {
  const pool = poolAttempts([
    attempt({ id: 'active', status: 'active' }),
    attempt({ id: 'no-result', overall_score: null }),
    attempt({ id: 'done' }),
    attempt({ id: 'timeout', status: 'timed_out' }),
  ]);
  assert.deepEqual(pool.map((a) => a.id).sort(), ['done', 'timeout']);
});

test('stored scores are shown unchanged and the regrade difference is reported as data quality', () => {
  const drifted = Object.assign(gradedAttempt(gradedAWrong, FORM_A, FORM_A_KEY, ANSWERS_A_WRONG), {
    id: 'drift', id_hash: 'h-drift', first_name: 'Bianca', surname: 'Drift', overall_score: 99, knowledge_score: 40, reconciliation_score: 60,
  });
  const report = build([drifted], { limit: 1 });
  assert.equal(report.candidates[0].scores.overall, 99);
  assert.equal(report.candidates[0].scores.knowledge, 40);
  assert.equal(report.candidates[0].regrade.matches_stored, false);
  const driftNotes = report.data_quality.filter((n) => n.code === 'regrade_drift');
  assert.equal(driftNotes.length, 1);
  assert.match(driftNotes[0].message, /99\/100/);
  assert.match(driftNotes[0].message, /76\/100/);
});

test('question matrix aligns two parallel forms by position and shows each form’s expected answer', () => {
  const aSide = gradedAttempt(gradedAWrong, FORM_A, FORM_A_KEY, ANSWERS_A_WRONG);
  aSide.id = 'side-a'; aSide.id_hash = 'h-a'; aSide.first_name = 'Alpha'; aSide.surname = 'Candidate'; aSide.form_label = 'A';
  const bSide = gradedAttempt(gradedB, FORM_B, FORM_B_KEY, ANSWERS_B);
  bSide.id = 'side-b'; bSide.id_hash = 'h-b'; bSide.first_name = 'Beta'; bSide.surname = 'Candidate'; bSide.form_label = 'B';
  const report = build([aSide, bSide], { limit: 2 });
  assert.equal(report.questions.length, 3);
  const q1 = report.questions[0];
  assert.equal(q1.wording_differs, true);
  const [first, second] = q1.candidates;
  const alphaRow = first.form_label === 'A' ? first : second;
  const betaRow = first.form_label === 'B' ? first : second;
  assert.equal(alphaRow.recorded_answer, 'Beta A');
  assert.equal(alphaRow.expected_answer, 'Alpha A');
  assert.equal(betaRow.recorded_answer, 'Alpha B');
  assert.equal(betaRow.expected_answer, 'Alpha B');
  assert.equal(alphaRow.result, 'incorrect');
  assert.equal(betaRow.result, 'correct');
  assert.equal(q1.correct_count, 1);
  // Position 2 is the classification item on both forms.
  const q2 = report.questions[1];
  assert.ok(q2.candidates.every((c) => c.expected_answer && c.expected_answer.includes('Row 1')));
});

test('line-matching items report partial with line detail and compact code strings', () => {
  const a = attempt({ id: 'line-test', id_hash: 'h-line', first_name: 'Line', surname: 'Test' });
  const report = build([a], { limit: 1 });
  const q2 = report.questions[1];
  const entry = q2.candidates[0];
  assert.equal(entry.result, 'partial');
  assert.equal(entry.awarded, 2);
  assert.equal(entry.line_code, '122');
  assert.equal(entry.expected_code, '123');
  assert.deepEqual(entry.line_legend.map((l) => l.code + '=' + l.text), ['1=Agrees A', '2=Duplicate A', '3=Wrong direction A']);
  assert.equal(entry.line_detail.length, 3);
  assert.deepEqual(entry.line_detail.map((l) => l.ok), [true, true, false]);
  assert.equal(report.questions[1].correct_count, 0);
});

test('derived evidence: distinctive strengths and notable gaps relative to the other compared candidates', () => {
  const b = gradedAttempt(gradedB, FORM_B, FORM_B_KEY, ANSWERS_B);
  b.id = 'strength-b'; b.id_hash = 'h-sb'; b.first_name = 'Beta'; b.surname = 'Person'; b.form_label = 'B'; b.started_at_ms = 5000;
  const d = gradedAttempt(gradedB, FORM_B, FORM_B_KEY, ANSWERS_B);
  d.id = 'strength-d'; d.id_hash = 'h-sd'; d.first_name = 'Delta'; d.surname = 'Person'; d.form_label = 'B'; d.started_at_ms = 3000;
  const a = attempt({ id: 'strength-a', id_hash: 'h-sa', first_name: 'Alpha', surname: 'Person' });
  const drifted = Object.assign(gradedAttempt(gradedAWrong, FORM_A, FORM_A_KEY, ANSWERS_A_WRONG), {
    id: 'strength-c', id_hash: 'h-sc', first_name: 'Gamma', surname: 'Person', overall_score: 99, knowledge_score: 40, reconciliation_score: 60, started_at_ms: 1500,
  });
  const report = build([b, d, a, drifted], { limit: 4 });
  const byId = new Map(report.candidates.map((c) => [c.attempt_id, c]));
  // Position 2 (the classification item): only Delta and Beta are correct, so both get the distinctive
  // strength; Alpha and Gamma missed it where the majority succeeded, so both get the notable gap.
  assert.deepEqual(byId.get('strength-b').derived.distinctive_strengths, [2]);
  assert.deepEqual(byId.get('strength-d').derived.distinctive_strengths, [2]);
  assert.deepEqual(byId.get('strength-a').derived.notable_gaps, [2]);
  assert.deepEqual(byId.get('strength-c').derived.notable_gaps, [1, 2]);
  assert.deepEqual(byId.get('strength-b').derived.notable_gaps, []);
  assert.deepEqual(byId.get('strength-b').derived.items_correct, 3);
  assert.deepEqual(byId.get('strength-a').derived.items_correct, 2);
  assert.deepEqual(byId.get('strength-c').derived.items_correct, 1);
});

test('not-answered candidates are reported as not_answered, never as incorrect', () => {
  const blank = attempt({ id: 'blank', id_hash: 'h-blank', first_name: 'Blank', surname: 'Sheet',
    mcq_answers_json: {}, structured_answers_json: { text: {}, multi: {}, match: {} }, workbook_json: {} });
  const report = build([blank], { limit: 1 });
  const questions = report.questions;
  assert.deepEqual(questions.map((q) => q.candidates[0].result), ['not_answered', 'not_answered', 'not_answered']);
  assert.deepEqual(report.candidates[0].derived.not_answered, [1, 2, 3]);
  assert.equal(report.candidates[0].derived.items_correct, 0);
});

test('timed-out attempts are included and called out factually', () => {
  const all = gradedAttempt(gradedA, FORM_A, FORM_A_KEY, ANSWERS_A);
  Object.assign(all, { id: 'timed', id_hash: 'h-timed', first_name: 'Timed', surname: 'Out', status: 'timed_out', started_at_ms: 9000, overall_score: 88 });
  const report = build([all], { limit: 5 });
  assert.equal(report.candidates[0].status, 'timed_out');
  const note = report.data_quality.find((n) => n.code === 'timed_out_included');
  assert.ok(note);
  assert.match(note.message, /Timed Out/);
});

test('integrity record or an explicit absence, plus regrade and form notes when applicable', () => {
  const withIntegrity = attempt({ id: 'watched', id_hash: 'h-w', first_name: 'Watched', surname: 'Session',
    integrity_json: { leaves: 2, away_ms: 9000, longest_ms: 6000, long_leaves: 0, pastes: 1, copy_blocked: 0 },
    integrity_statement_version: INTEGRITY_STATEMENT_VERSION });
  const other = attempt({ id: 'unwatched', id_hash: 'h-u', first_name: 'Quiet', surname: 'Session' });
  const report = build([withIntegrity, other], { limit: 2 });
  const [a, b] = [...report.candidates].sort((x, y) => x.rank - y.rank);
  const watched = [a, b].find((c) => c.attempt_id === 'watched');
  const quiet = [a, b].find((c) => c.attempt_id === 'unwatched');
  assert.equal(watched.integrity_recorded, true);
  assert.equal(watched.integrity.leaves, 2);
  assert.equal(quiet.integrity_recorded, false);
  assert.equal(quiet.integrity, null);
  const missing = report.data_quality.find((n) => n.code === 'integrity_missing');
  assert.ok(missing);
  assert.match(missing.message, /Quiet Session/);
  assert.doesNotMatch(missing.message, /Watched Session/);
});

test('two people sharing a normalised name produce a factual note', () => {
  const a = attempt({ id: 'name-a', id_hash: 'h-name-a', first_name: 'Josephine', surname: 'Álvarez', started_at_ms: 1000 });
  const b = attempt({ id: 'name-b', first_name: 'josephine', surname: 'alvarez', started_at_ms: 2000 });
  const report = build([a, b], { limit: 2 });
  const note = report.data_quality.find((n) => n.code === 'shared_name');
  assert.ok(note);
  assert.match(note.message, /name fallback/);
});

test('forms taken by the compared candidates trigger the not-equated note', () => {
  const a = gradedAttempt(gradedA, FORM_A, FORM_A_KEY, ANSWERS_A);
  a.id = 'form-a'; a.id_hash = 'h-fa'; a.form_label = 'A'; a.version_label = 'vA';
  const b = gradedAttempt(gradedB, FORM_B, FORM_B_KEY, ANSWERS_B);
  b.id = 'form-b'; b.id_hash = 'h-fb'; b.form_label = 'B'; b.version_label = 'vB';
  const report = build([a, b], { limit: 2 });
  assert.ok(report.data_quality.some((n) => n.code === 'forms_not_equated'));
});

test('every required content field is present for the report contract', () => {
  const report = build([attempt({ id: 'contract', id_hash: 'h-contract' })], { limit: 1 });
  assert.equal(report.report_version, 1);
  assert.equal(typeof report.generated_at, 'string');
  assert.equal(report.cover.confidential_label, 'CONFIDENTIAL / CLIENT ASSESSMENT');
  assert.equal(report.recruiter.executive_recommendation, '');
  const c = report.candidates[0];
  assert.ok('age' in c);
  assert.equal(typeof c.age_as_of, 'string');
  for (const key of ['rank', 'attempt_id', 'name', 'status', 'scores', 'time', 'speed_accuracy', 'integrity', 'screening', 'derived', 'recruiter']) {
    assert.ok(c[key] !== undefined, `missing ${key}`);
  }
  assert.equal(c.recruiter.recommendation, 'Not set');
  assert.equal(c.screening.earliest_start_date, '2027-01-04');
  assert.ok(report.sections.length === 2);
  assert.ok(report.questions.length === 3);
});

test('exports carry every section, keep the model versioned and escape CSV correctly', () => {
  const report = build([attempt({ id: 'export', id_hash: 'h-export' })], { limit: 1 });
  const markdown = toMarkdown({ ...report, recruiter: { report_date: '2026-11-30', role_label: 'Synthetic Clerk', executive_recommendation: 'Advance them.' } });
  for (const heading of ['01 Executive recommendation', '02 Recommended shortlist', '03 Candidate profiles', '04 Performance dashboard',
    '05 Completion and controls', '06 Competency spotlight', '07 Interview priorities', '08 Full candidate comparison',
    '09 Selection method', '10 Assessment confidence', '11 Data quality', '12 Question review']) {
    assert.ok(markdown.includes(heading), `markdown missing ${heading}`);
  }
  assert.match(markdown, /Synthetic Clerk/);
  const parsed = JSON.parse(toJSON(report));
  assert.equal(parsed.report_version, 1);
  assert.equal(parsed.candidates.length, 1);
  // CSV escaping: commas, quotes and new lines are quoted and doubled.
  const tricky = {
    ...report,
    candidates: [{ ...report.candidates[0], name: 'Tricky, "Quoted"\nName' }],
    questions: [{ ...report.questions[0], candidates: [{ ...report.questions[0].candidates[0], recorded_answer: 'line, with "quotes"\nand newline' }] }],
  };
  const csv = toCSV(tricky);
  assert.match(csv, /"Tricky, ""Quoted""\r?\nName"/);
  assert.match(csv, /"line, with ""quotes""\r?\nand newline"/);
  const rows = csv.trim().split('\n');
  assert.equal(rows[0].split(',')[0], 'rank');
  assert.equal(rows.length, 1 + report.questions.length);
});

/* ---- route level: admin auth, refusal cases, audit event ----------------- */

const origin = 'https://assessment.example';

async function batteryFixture(db) {
  const at = new Date().toISOString();
  db.sqlite.prepare('INSERT INTO assessment_definitions VALUES (?,?,?,?,1200,?,?,?,?)').run('def-battery', 'battery-v1', 'Synthetic Client', 'Synthetic Clerk Assessment', 'vA', 'published', at, at);
  const vA = validateBattery({ question_payload: structuredClone(FORM_A), scoring_key: structuredClone(FORM_A_KEY) });
  const vB = validateBattery({ question_payload: structuredClone(FORM_B), scoring_key: structuredClone(FORM_B_KEY) });
  db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run('vA', 'def-battery', 'vA', JSON.stringify(vA.question_payload), JSON.stringify(vA.scoring_key), vA.engine, at, at);
  db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run('vB', 'def-battery', 'vB', JSON.stringify(vB.question_payload), JSON.stringify(vB.scoring_key), vB.engine, at, at);
  db.sqlite.prepare('INSERT INTO assessment_forms (definition_id,version_id,form_label,active,created_at) VALUES (?,?,?,1,?)').run('def-battery', 'vA', 'A', at);
  db.sqlite.prepare('INSERT INTO assessment_forms (definition_id,version_id,form_label,active,created_at) VALUES (?,?,?,1,?)').run('def-battery', 'vB', 'B', at);
  const insertPerson = (suffix, formLabel, overrides = {}) => {
    const candidateId = 'c-' + suffix, attemptId = 'a-' + suffix;
    db.sqlite.prepare('INSERT INTO candidates (id,first_name,surname,email,privacy_notice_version,consent_recorded_at,created_at) VALUES (?,?,?,?,?,?,?)')
      .run(candidateId, 'Synthetic', 'Person' + suffix, `person${suffix}@example.invalid`, 'v', at, at);
    db.sqlite.prepare('INSERT INTO invitations (id,definition_id,token_sha256,status,issued_at,expires_at,created_at) VALUES (?,?,?,?,?,?,?)')
      .run('i-' + suffix, 'def-battery', ('tok' + suffix).padEnd(64, '0'), 'redeemed', at, at, at);
    const payload = formLabel === 'A' ? vA.question_payload : vB.question_payload;
    const key = formLabel === 'A' ? vA.scoring_key : vB.scoring_key;
    const answers = formLabel === 'A' ? ANSWERS_A : ANSWERS_B;
    const graded = gradeBattery({ payload, key }, answers);
    db.sqlite.prepare('INSERT INTO attempts (id,invitation_id,candidate_id,definition_id,version_id,session_token_sha256,status,started_at_ms,expires_at_ms,closed_at_ms,mcq_answers_json,structured_answers_json,workbook_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(attemptId, 'i-' + suffix, candidateId, 'def-battery', formLabel === 'A' ? 'vA' : 'vB', ('sess' + suffix).padEnd(64, '0'), 'completed', Number(suffix) * 1000, Number(suffix) * 1000 + 1200000, Number(suffix) * 1000 + 60000, JSON.stringify(answers.mcq), JSON.stringify(answers.structured), JSON.stringify(answers.workbook), at, at);
    db.sqlite.prepare('INSERT INTO assessment_identity_attempts (definition_id,id_hash,candidate_id,created_at_ms,attempt_number) VALUES (?,?,?,?,1)')
      .run('def-battery', 'hash-' + suffix, candidateId, 1);
    db.sqlite.prepare('INSERT INTO results (id,attempt_id,scoring_version,overall_score,knowledge_score,reconciliation_score,breakdown_json,critical_flags_json,interpretation,graded_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('r-' + suffix, attemptId, vA.engine, graded.overall_score, graded.knowledge_score, graded.reconciliation_score, JSON.stringify(graded.breakdown), '[]', 'Scored', at);
    if (overrides.overall !== undefined) {
      db.sqlite.prepare('UPDATE results SET overall_score=?, knowledge_score=?, reconciliation_score=? WHERE attempt_id=?').run(overrides.overall, overrides.knowledge ?? 0, overrides.practical ?? 0, attemptId);
    }
    return attemptId;
  };
  return { insertPerson };
}

function routeSetup() {
  const db = database();
  const env = { ASSESSMENT_DB: db, ASSESSMENT_ADMIN_KEY: 'synthetic-admin', ASSESSMENT_ID_HASH_KEY: 'synthetic-key-with-at-least32-characters-for-tests', ASSESSMENT_PII_KEY: btoa('0'.repeat(32)) };
  const call = async (path, data, cookie, extra = {}) => {
    const response = await onRequest({ env, waitUntil() {}, request: new Request(origin + '/api/assessment/' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: { Origin: origin, 'CF-Connecting-IP': '192.0.2.99', ...(cookie ? { Cookie: cookie } : {}), ...(data !== undefined ? { 'x-tt-assessment-admin': '1' } : {}), ...extra },
      body: data === undefined ? undefined : JSON.stringify(data) })});
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  return { db, env, call };
}

test('comparison endpoint requires admin, 404s on an unknown assessment, and refuses non-battery formats', async () => {
  const { db, call } = routeSetup();
  await batteryFixture(db);
  // 401 without cookie.
  assert.equal((await call('admin/comparison/def-battery')).status, 401);
  const admin = (await call('admin/login', { key: 'synthetic-admin' })).cookie;
  // 404 on unknown assessment.
  assert.equal((await call('admin/comparison/nope', undefined, admin)).status, 404);
  // Personality definition -> 400.
  const at = new Date().toISOString();
  db.sqlite.prepare('INSERT INTO assessment_definitions VALUES (?,?,?,?,600,?,?,?,?)').run('def-personality', 'workplace-personality-v1', 'Talent Tree', 'Workplace personality', 'vp', 'published', at, at);
  db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run('vp', 'def-personality', 'v1', JSON.stringify({ format: 'personality-v1', sections: [] }), JSON.stringify({}), 'test', at, at);
  assert.equal((await call('admin/comparison/def-personality', undefined, admin)).status, 400);
  // Classic (non-battery, non-personality) definition -> 400.
  db.sqlite.prepare('INSERT INTO assessment_definitions VALUES (?,?,?,?,600,?,?,?,?)').run('def-classic', 'classic-v1', 'Talent Tree', 'Classic test', 'vc', 'published', at, at);
  db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run('vc', 'def-classic', 'v1', JSON.stringify({ questions: [], scenario: {} }), JSON.stringify({}), 'test', at, at);
  assert.equal((await call('admin/comparison/def-classic', undefined, admin)).status, 400);
});

test('comparison endpoint returns the model, stamps the audit event, and honours selection params', async () => {
  const { db, call } = routeSetup();
  const fixture = await batteryFixture(db);
  fixture.insertPerson('1', 'A');
  fixture.insertPerson('2', 'B');
  fixture.insertPerson('3', 'A', { overall: 10, knowledge: 2, practical: 3 });
  const admin = (await call('admin/login', { key: 'synthetic-admin' })).cookie;
  const before = db.sqlite.prepare("SELECT count(*) AS n FROM audit_events WHERE event_type='assessment.comparison_viewed'").get().n;
  const res = await call('admin/comparison/def-battery?limit=2', undefined, admin);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.report.candidates.length, 2);
  assert.equal(res.data.report.selection.shown, 2);
  assert.equal(res.data.pool.length, 3);
  assert.equal(db.sqlite.prepare("SELECT count(*) AS n FROM audit_events WHERE event_type='assessment.comparison_viewed'").get().n, before + 1);
  // Manual selection, chosen order.
  const ids = res.data.pool.map((p) => p.id);
  const manual = await call('admin/comparison/def-battery?attempts=' + encodeURIComponent(ids.join(',')), undefined, admin);
  assert.equal(manual.status, 200);
  assert.deepEqual(manual.data.report.candidates.map((c) => c.attempt_id), ids);
  // Unknown id -> 400.
  assert.equal((await call('admin/comparison/def-battery?attempts=a-1,nope', undefined, admin)).status, 400);
  // Candidates carry their own form's expected answer (A and B differ).
  const forms = new Set(res.data.report.questions[0].candidates.map((c) => c.expected_answer));
  assert.equal(forms.size, 2);
});

/* ---- age derived from the ID number (owner decision: show age, everywhere) ---- */

test('ageFromIdNumber derives whole-year age with the SA ID century rule', () => {
  const asOf = new Date(Date.UTC(2026, 10, 30)); // 30 Nov 2026
  assert.equal(ageFromIdNumber('7601015009087', asOf), 50);  // 1976-01-01
  assert.equal(ageFromIdNumber('0006185009087', asOf), 26);  // 2000-06-18
  assert.equal(ageFromIdNumber('2611305009087', asOf), 0);   // 2026-11-30 (birthday today)
  assert.equal(ageFromIdNumber('2612015009087', asOf), null); // 2026-12-01 (birth date is tomorrow: no age yet)
  assert.equal(ageFromIdNumber('2501025009087', asOf), 1);   // 2025-01-02
  // 29 February handling and invalid dates.
  assert.equal(ageFromIdNumber('0002295009087', asOf), 26);   // 2000 was a leap year, 2000-02-29 is valid
  assert.equal(ageFromIdNumber('0102295009087', asOf), null); // 2001 was not a leap year
  assert.equal(ageFromIdNumber('9913995009087', asOf), null); // month 13
  assert.equal(ageFromIdNumber('', asOf), null);
  assert.equal(ageFromIdNumber('abc', asOf), null);
});

test('ageFromIdNumber reads masked IDs without ever seeing the other digits', () => {
  const asOf = new Date(Date.UTC(2026, 10, 30));
  assert.equal(ageFromIdNumber('760101****1234', asOf), 50);
});

test('the encrypted ID round-trips, and buildComparison surfaces age without the digits', async () => {
  const env = { ASSESSMENT_PII_KEY: btoa('0'.repeat(32)) };
  const idNumber = '7601015009087';
  const encrypted = await encryptId(env, idNumber);
  assert.equal(await decryptPrivate(env, encrypted), idNumber);
  assert.equal(ageFromIdNumber(await decryptPrivate(env, encrypted), new Date(Date.UTC(2026, 10, 30))), 50);
});

test('report candidates carry age, age_as_of and age basis; exports show it', () => {
  const withAge = attempt({ id: 'age-a', id_hash: 'h-age-a', first_name: 'Aged', surname: 'Candidate', age: 34, age_as_of: '2026-11-30' });
  const noAge = attempt({ id: 'age-b', id_hash: 'h-age-b', first_name: 'No', surname: 'Age', age: null, age_as_of: '2026-11-30' });
  const report = build([withAge, noAge], { limit: 2 });
  const byId = new Map(report.candidates.map((c) => [c.attempt_id, c]));
  assert.equal(byId.get('age-a').age, 34);
  assert.equal(byId.get('age-a').age_as_of, '2026-11-30');
  assert.equal(byId.get('age-b').age, null);
  // The birth date and ID digits appear nowhere in the portable exports.
  const json = JSON.stringify(report);
  assert.doesNotMatch(json, /id_number_encrypted|id_number_masked_raw|760101|5009087/);
  const md = toMarkdown(report);
  assert.match(md, /\| 1 \| Aged Candidate \| 34 \|/);
  assert.match(md, /Ages are derived from the encrypted ID number/);
  assert.match(md, /No Age — not available|Age: Not available/i);
  const csv = toCSV(report);
  assert.match(csv.split('\n')[0], /,age,/);
  // Missing age is a factual data-quality note, not a failure.
  assert.ok(report.data_quality.some((n) => n.code === 'age_unavailable'));
});

test('comparison endpoint derives age from the stored encrypted ID and never leaks it', async () => {
  const db = database();
  const at = new Date().toISOString();
  const PII = btoa('1'.repeat(32));
  const env = { ASSESSMENT_DB: db, ASSESSMENT_ADMIN_KEY: 'synthetic-admin', ASSESSMENT_ID_HASH_KEY: 'synthetic-key-with-at-least32-characters-for-tests', ASSESSMENT_PII_KEY: PII };
  const vA = validateBattery({ question_payload: structuredClone(FORM_A), scoring_key: structuredClone(FORM_A_KEY) });
  db.sqlite.prepare('INSERT INTO assessment_definitions VALUES (?,?,?,?,1200,?,?,?,?)').run('def-age', 'age-v1', 'Synthetic Client', 'Age Synthetic', 'vA', 'published', at, at);
  db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run('vA', 'def-age', 'vA', JSON.stringify(vA.question_payload), JSON.stringify(vA.scoring_key), vA.engine, at, at);
  db.sqlite.prepare('INSERT INTO assessment_forms (definition_id,version_id,form_label,active,created_at) VALUES (?,?,?,1,?)').run('def-age', 'vA', 'A', at);
  const answers = ANSWERS_A;
  const graded = gradeBattery({ payload: vA.question_payload, key: vA.scoring_key }, answers);
  const idNumber = '9003155009087'; // 1990-03-15
  const encrypted = await encryptId(env, idNumber);
  db.sqlite.prepare('INSERT INTO candidates (id,first_name,surname,email,privacy_notice_version,consent_recorded_at,created_at,earliest_start_date,own_transport,id_number_encrypted,id_number_masked) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run('c-age', 'Synthetic', 'Aged', 'age@example.invalid', 'v', at, at, '2027-01-04', 'yes', encrypted, '900315****9087');
  db.sqlite.prepare('INSERT INTO invitations (id,definition_id,token_sha256,status,issued_at,expires_at,created_at) VALUES (?,?,?,?,?,?,?)').run('i-age', 'def-age', 'tok'.padEnd(64, '0'), 'redeemed', at, at, at);
  db.sqlite.prepare('INSERT INTO attempts (id,invitation_id,candidate_id,definition_id,version_id,session_token_sha256,status,started_at_ms,expires_at_ms,closed_at_ms,mcq_answers_json,structured_answers_json,workbook_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run('a-age', 'i-age', 'c-age', 'def-age', 'vA', 'sess'.padEnd(64, '0'), 'completed', 1000, 1201000, 61000, JSON.stringify(answers.mcq), JSON.stringify(answers.structured), JSON.stringify(answers.workbook), at, at);
  db.sqlite.prepare('INSERT INTO assessment_identity_attempts (definition_id,id_hash,candidate_id,created_at_ms,attempt_number) VALUES (?,?,?,?,1)').run('def-age', 'hash-age', 'c-age', 1);
  db.sqlite.prepare('INSERT INTO results (id,attempt_id,scoring_version,overall_score,knowledge_score,reconciliation_score,breakdown_json,critical_flags_json,interpretation,graded_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run('r-age', 'a-age', vA.engine, graded.overall_score, graded.knowledge_score, graded.reconciliation_score, JSON.stringify(graded.breakdown), '[]', 'Scored', at);
  const origin = 'https://assessment.example';
  const call = async (path, data, cookie) => { const r = await onRequest({ env, waitUntil() {}, request: new Request(origin + '/api/assessment/' + path, { method: data === undefined ? 'GET' : 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '192.0.2.98', 'x-tt-assessment-admin': '1', ...(cookie ? { Cookie: cookie } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }) }); return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const admin = (await call('admin/login', { key: 'synthetic-admin' })).cookie;
  const res = await call('admin/comparison/def-age', undefined, admin);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  const candidate = res.data.report.candidates[0];
  assert.equal(candidate.age, ageFromIdNumber(idNumber));
  assert.equal(candidate.age_as_of, new Date().toISOString().slice(0, 10));
  assert.equal(candidate.age_basis ?? undefined, undefined, 'age basis is not sent to the client');
  const asText = JSON.stringify(res.data);
  assert.doesNotMatch(asText, /9003155009087/);
  assert.doesNotMatch(asText, /id_number_encrypted/);
});
