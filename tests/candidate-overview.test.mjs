import {test} from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/assessment/[[path]].js';
import {buildOverview} from '../functions/lib/candidate-overview.js';
import {encryptId} from '../functions/lib/candidate-privacy.js';
import {database} from './helpers/assessment-db.mjs';

/* Candidate overview: one person across assessments. Synthetic people and synthetic ID numbers only. */
const origin = 'https://assessment.example';
const ID_A = '9001015009087', ID_B = '8505055800082', ID_C = '9202020800081';

async function setup(envExtra = {}) {
  const db = database(), at = new Date().toISOString();
  const env = {ASSESSMENT_DB: db, ALLOW_ADMIN_KEY_LOGIN: 'true', ASSESSMENT_ADMIN_KEY: 'synthetic-admin',
    ASSESSMENT_ID_HASH_KEY: 'synthetic-key-with-at-least32-characters-for-tests', ASSESSMENT_PII_KEY: btoa('0'.repeat(32)), ...envExtra};
  const run = (sql, ...args) => db.sqlite.prepare(sql).run(...args);
  for (const [id, slug, title] of [['ar', 'ar-synthetic', 'Synthetic Receivable'], ['ap', 'ap-synthetic', 'Synthetic Payable'], ['hr', 'hr-synthetic', 'Synthetic HR']]) {
    run('INSERT INTO assessment_definitions VALUES (?,?,?,?,1200,?,?,?,?)', id, slug, 'Synthetic Client', title, 'v-' + id, 'published', at, at);
    run('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)', 'v-' + id, id, 'v1', '{}', '{}', 'battery-v2', at, at);
  }
  let n = 0;
  async function attempt({def, first, surname, email, idNumber, score, status = 'completed', number = 1, start}) {
    n += 1;
    const attemptId = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const started = start ?? 1_700_000_000_000 + n * 60_000;
    run('INSERT INTO candidates (id,first_name,surname,email,privacy_notice_version,consent_recorded_at,created_at,id_number_encrypted,id_number_masked) VALUES (?,?,?,?,?,?,?,?,?)',
      'c' + n, first, surname, email, 'test', at, at, idNumber ? await encryptId(env, idNumber) : null, idNumber ? idNumber.slice(0, 6) + '***' : null);
    run("INSERT INTO invitations (id,definition_id,token_sha256,status,issued_at,expires_at,created_at) VALUES (?,?,?,'redeemed',?,?,?)", 'i' + n, def, 't' + n, at, at, at);
    run('INSERT INTO attempts (id,invitation_id,candidate_id,definition_id,version_id,session_token_sha256,status,started_at_ms,expires_at_ms,closed_at_ms,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      attemptId, 'i' + n, 'c' + n, def, 'v-' + def, 's' + n, status, started, started + 1_200_000, status === 'active' ? null : started + 600_000, at, at);
    if (idNumber) run('INSERT INTO assessment_identity_attempts VALUES (?,?,?,?,?)', def, 'h-' + def + idNumber, 'c' + n, started, number);
    if (score) run('INSERT INTO results (id,attempt_id,scoring_version,overall_score,knowledge_score,reconciliation_score,breakdown_json,critical_flags_json,interpretation,graded_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      'r' + n, attemptId, 'battery-v2', score[0], score[1], score[2], '{}', '[]', '', at);
    return attemptId;
  }
  async function call(path, cookie) {
    const response = await onRequest({env, request: new Request(origin + '/api/assessment/' + path, {headers: {Origin: origin, ...(cookie ? {Cookie: cookie} : {})}}), waitUntil() {}});
    return {status: response.status, data: await response.json(), text: ''};
  }
  async function login() {
    const response = await onRequest({env, request: new Request(origin + '/api/assessment/admin/login', {method: 'POST', headers: {Origin: origin, 'CF-Connecting-IP': '192.0.2.9'}, body: JSON.stringify({key: 'synthetic-admin'})})});
    return response.headers.get('set-cookie').split(';')[0];
  }
  return {db, env, attempt, call, login};
}

test('one person is matched across assessments by ID number, with their best score and rank in each', async () => {
  const t = await setup();
  const arFirst = await t.attempt({def: 'ar', first: 'Syn', surname: 'Alpha', email: 'alpha@example.invalid', idNumber: ID_A, score: [60, 20, 40]});
  const arSecond = await t.attempt({def: 'ar', first: 'Syn', surname: 'Alpha', email: 'alpha@example.invalid', idNumber: ID_A, score: [82, 32, 50], number: 2});
  await t.attempt({def: 'ap', first: 'Syn', surname: 'Alpha-Jones', email: 'alpha.new@example.invalid', idNumber: ID_A, score: [70, 30, 40]});
  await t.attempt({def: 'hr', first: 'Syn', surname: 'Alpha-Jones', email: 'alpha.new@example.invalid', idNumber: ID_A, status: 'abandoned'});
  await t.attempt({def: 'ar', first: 'Syn', surname: 'Beta', email: 'beta@example.invalid', idNumber: ID_B, score: [90, 35, 55]});
  await t.attempt({def: 'ap', first: 'Syn', surname: 'Beta', email: 'beta@example.invalid', idNumber: ID_B, score: [70, 30, 40]});
  // Same name as Beta, different ID number: a different person.
  await t.attempt({def: 'ar', first: 'Syn', surname: 'Beta', email: 'other@example.invalid', idNumber: ID_C, score: [40, 10, 30]});
  // Older rows with no stored ID: matched by email only.
  await t.attempt({def: 'ar', first: 'Old', surname: 'Record', email: 'Old@Example.invalid', score: [55, 20, 35]});
  await t.attempt({def: 'ap', first: 'Old', surname: 'Record', email: 'old@example.invalid', score: [65, 25, 40]});

  assert.equal((await t.call('admin/people')).status, 401);
  const cookie = await t.login();
  const {status, data} = await t.call('admin/people', cookie);
  assert.equal(status, 200, JSON.stringify(data));
  const raw = JSON.stringify(data);
  for (const id of [ID_A, ID_B, ID_C]) assert.ok(!raw.includes(id) && !raw.includes(id.slice(0, 6) + '***'), 'no ID number or masked ID leaves the server');
  assert.ok(!/id_number_(encrypted|masked)|id_hash/.test(raw), 'no ID fields at all');

  assert.equal(data.totals.people, 4);
  assert.equal(data.totals.multi_assessment_people, 3);
  assert.equal(data.totals.matched_by_email, 1);

  const alpha = data.people.find((p) => p.email === 'alpha.new@example.invalid');
  assert.equal(alpha.name, 'Syn Alpha-Jones', 'latest name');
  assert.deepEqual(alpha.other_emails, ['alpha@example.invalid']);
  assert.equal(alpha.matched_by, 'id_number');
  assert.equal(alpha.assessments_taken, 3);
  assert.equal(alpha.assessments_scored, 2);
  assert.equal(alpha.attempts_total, 4);
  assert.equal(alpha.average_best, 76);
  assert.equal(alpha.best_single, 82);
  const ar = alpha.assessments.find((a) => a.definition_id === 'ar');
  assert.equal(ar.best.attempt_id, arSecond);
  assert.deepEqual(ar.attempts.map((x) => x.attempt_id), [arFirst, arSecond]);
  assert.deepEqual([ar.rank, ar.of], [2, 4], 'second of four people in the receivable assessment');
  const ap = alpha.assessments.find((a) => a.definition_id === 'ap');
  assert.deepEqual([ap.rank, ap.of], [1, 3], 'a tie at 70/30/40 shares first place');
  const hr = alpha.assessments.find((a) => a.definition_id === 'hr');
  assert.equal(hr.best, null);
  assert.equal(hr.attempts[0].status, 'abandoned');

  const beta = data.people.find((p) => p.email === 'beta@example.invalid');
  assert.equal(beta.average_best, 80);
  assert.equal(beta.top_placings, 2);
  assert.ok(data.people.find((p) => p.email === 'other@example.invalid').assessments_taken === 1);
  const old = data.people.find((p) => p.matched_by === 'email');
  assert.equal(old.assessments_scored, 2, 'email match ignores case');

  // Default order: most assessments scored, then average of best scores.
  assert.deepEqual(data.people.slice(0, 3).map((p) => p.name), ['Syn Beta', 'Syn Alpha-Jones', 'Old Record']);
  const arLeader = data.assessments.find((a) => a.definition_id === 'ar');
  assert.deepEqual([arLeader.top.name, arLeader.top.overall, arLeader.scored_people], ['Syn Beta', 90, 4]);
  assert.equal(data.assessments.find((a) => a.definition_id === 'ap').tied_at_top, 2);

  assert.equal(t.db.sqlite.prepare("SELECT count(*) n FROM audit_events WHERE event_type='assessment.people_viewed'").get().n, 1);
});

test('without the identity key the overview refuses rather than guessing', async () => {
  const t = await setup({ASSESSMENT_ID_HASH_KEY: undefined});
  await t.attempt({def: 'ar', first: 'Syn', surname: 'Alpha', email: 'a@example.invalid', score: [50, 20, 30]});
  const cookie = await t.login();
  assert.equal((await t.call('admin/people', cookie)).status, 503);
});

test('buildOverview is deterministic for equal scores and handles an empty store', () => {
  assert.deepEqual(buildOverview([]).people, []);
  const row = (key, def, score, start) => ({person_key: key, key_basis: 'id', definition_id: def, slug: def, title: def.toUpperCase(), client_name: 'C',
    attempt_id: key + def + start, status: 'completed', started_at_ms: start, first_name: key, surname: 'X', email: key + '@x.invalid',
    overall_score: score, knowledge_score: 20, reconciliation_score: score - 20});
  const o = buildOverview([row('p1', 'ar', 70, 1), row('p2', 'ar', 70, 2), row('p3', 'ar', 50, 3)]);
  assert.deepEqual(o.people.map((p) => [p.name, p.assessments[0].rank]), [['p2 X', 1], ['p1 X', 1], ['p3 X', 3]], 'equal scores share first place; the more recent activity lists first');
});
