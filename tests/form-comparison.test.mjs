import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareForms} from '../functions/lib/form-comparison.js';
import {onRequest} from '../functions/api/assessment/[[path]].js';
import {database} from './helpers/assessment-db.mjs';
import {SYNTHETIC} from './fixtures/synthetic-assessment.mjs';

/* Per-form score comparison (owner decision 2026-11-27). Synthetic numbers only. */
const row = (form, score, extra = {}) => ({slug: 'x-clerk-v1', title: 'Synthetic', form_label: form, version_label: 'v' + form, form_active: 1, attempt_number: 1, overall_score: score, knowledge_score: score * 0.4, reconciliation_score: score * 0.6, ...extra});
const many = (form, scores) => scores.map((s) => row(form, s));
const spread = (centre, n) => Array.from({length: n}, (_, i) => centre - 10 + (i % 21)); // mean = centre for n a multiple of 21, else close

test('collecting until every live form has 30 first attempts, and says how many each needs', () => {
  const [a] = compareForms([...many('A', spread(60, 30)), ...many('B', spread(60, 12)), ...many('C', [])]);
  assert.equal(a.status, 'collecting');
  assert.match(a.message, /form B needs 18 more first attempts/);
  // C has no rows at all, so it does not appear; the server adds placeholders for live forms without results.
  assert.deepEqual(a.forms.map((f) => f.form_label), ['A', 'B']);
});

test('equal forms pass; a gap over 5 marks is flagged, and the margin says whether it may be chance', () => {
  const equal = compareForms([...many('A', spread(60, 42)), ...many('B', spread(62, 42)), ...many('C', spread(61, 42))])[0];
  assert.equal(equal.status, 'ok');
  assert.equal(equal.gap, 2);
  const wide = compareForms([...many('A', spread(70, 42)), ...many('B', spread(60, 42)), ...many('C', spread(64, 42))])[0];
  assert.equal(wide.status, 'review');
  assert.equal(wide.highest, 'A'); assert.equal(wide.lowest, 'B'); assert.equal(wide.gap, 10);
  assert.ok(wide.gap_margin > 0 && wide.gap - wide.gap_margin > 0);
  assert.match(wide.message, /unlikely to be chance/);
  // Same 6-mark gap, but very noisy scores: flagged, with the warning that it may be chance.
  const noisy = (centre) => Array.from({length: 30}, (_, i) => centre + (i % 2 ? 30 : -30));
  const unsure = compareForms([...many('A', noisy(56)), ...many('B', noisy(50))])[0];
  assert.equal(unsure.status, 'review');
  assert.match(unsure.message, /may be chance/);
});

test('second attempts and replaced versions are left out of the comparison', () => {
  const rows = [...many('A', spread(60, 30)), ...many('B', spread(60, 30)),
    ...many('B', Array(30).fill(100)).map((r) => ({...r, attempt_number: 2})),
    ...many('B', Array(5).fill(5)).map((r) => ({...r, version_label: 'vOld', form_active: 0}))];
  const [a] = compareForms(rows);
  assert.equal(a.status, 'ok');
  assert.equal(a.later_attempts_excluded, 30);
  assert.deepEqual(a.earlier_versions.map((f) => [f.form_label, f.version_label, f.n, f.mean]), [['B', 'vOld', 5, 5]]);
  assert.equal(a.forms.find((f) => f.form_label === 'B').n, 30);
});

test('the admin endpoint reports live forms, including ones with no results yet, and needs sign-in', async () => {
  const db = database(), at = new Date().toISOString();
  db.sqlite.prepare('INSERT INTO assessment_definitions VALUES (?,?,?,?,600,?,?,?,?)').run('def', 'x-clerk-v1', 'Talent Tree', 'Synthetic comparison', 'vA', 'published', at, at);
  for (const L of ['A', 'B']) {
    db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run('v' + L, 'def', 'v' + L, JSON.stringify(SYNTHETIC.question_payload), JSON.stringify(SYNTHETIC.scoring_key), 'test', at, at);
    db.sqlite.prepare('INSERT INTO assessment_forms (definition_id,version_id,form_label,active,created_at) VALUES (?,?,?,1,?)').run('def', 'v' + L, L, at);
  }
  // Three graded first attempts on form A, none on B.
  for (let i = 0; i < 3; i++) {
    db.sqlite.prepare("INSERT INTO candidates (id,first_name,surname,email,privacy_notice_version,consent_recorded_at,created_at) VALUES (?,?,?,?,?,?,?)").run('c' + i, 'Synthetic', 'Candidate', `s${i}@example.invalid`, 'v', at, at);
    db.sqlite.prepare("INSERT INTO invitations (id,definition_id,token_sha256,status,issued_at,expires_at,created_at) VALUES (?,?,?,'redeemed',?,?,?)").run('i' + i, 'def', 'tok' + i, at, at, at);
    db.sqlite.prepare("INSERT INTO attempts (id,invitation_id,candidate_id,definition_id,version_id,session_token_sha256,status,started_at_ms,expires_at_ms,created_at,updated_at) VALUES (?,?,?,?,?,?,'completed',1,2,?,?)").run('a' + i, 'i' + i, 'c' + i, 'def', 'vA', 'sess' + i, at, at);
    db.sqlite.prepare("INSERT INTO results (id,attempt_id,scoring_version,overall_score,knowledge_score,reconciliation_score,breakdown_json,critical_flags_json,interpretation,graded_at) VALUES (?,?,?,?,?,?,'{}','[]','x',?)").run('r' + i, 'a' + i, 't', 50 + i * 10, 20, 30, at);
  }
  const env = {ASSESSMENT_DB: db, ALLOW_ADMIN_KEY_LOGIN: 'true', ASSESSMENT_ADMIN_KEY: 'synthetic-admin', ASSESSMENT_ID_HASH_KEY: 'synthetic-key-with-at-least32-characters-for-tests', ASSESSMENT_PII_KEY: btoa('0'.repeat(32))};
  const origin = 'https://assessment.example';
  const call = async (path, data, cookie) => { const r = await onRequest({env, waitUntil() {}, request: new Request(origin + '/api/assessment/' + path, {method: data === undefined ? 'GET' : 'POST', headers: {Origin: origin, 'x-tt-assessment-admin': '1', ...(cookie ? {Cookie: cookie} : {})}, body: data === undefined ? undefined : JSON.stringify(data)})}); return {status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0]}; };
  assert.equal((await call('admin/forms')).status, 401);
  const admin = (await call('admin/login', {key: env.ASSESSMENT_ADMIN_KEY})).cookie;
  const res = await call('admin/forms', undefined, admin);
  assert.equal(res.status, 200, JSON.stringify(res.data));
  const [a] = res.data.assessments;
  assert.equal(a.slug, 'x-clerk-v1');
  assert.deepEqual(a.forms.map((f) => [f.form_label, f.n, f.mean]), [['A', 3, 60], ['B', 0, null]]);
  assert.equal(a.status, 'collecting');
  assert.match(a.message, /form A needs 27 more first attempts, form B needs 30 more first attempts/);
  assert.doesNotMatch(JSON.stringify(res.data), /s0@example|first_name|email/);
});
