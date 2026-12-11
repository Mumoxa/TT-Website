import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/assessment/[[path]].js';
import {database} from './helpers/assessment-db.mjs';
import {screeningFixture} from './helpers/screening-fixture.mjs';
import {INTEGRITY_STATEMENT_VERSION} from '../src/assessments/integrity.js';
import {SYNTHETIC_BATTERY, SYNTHETIC_BATTERY_KEY} from './fixtures/synthetic-battery.mjs';

/* The release gate for preparation content: the catalogue reports prep_available per published
   version, publish refuses a colliding draft, and start never consults prep. Synthetic data only. */
const origin = 'https://assessment.example';
// A key whose numeric answer equals the AP prep's corrected-ledger answer (17 570.00).
const COLLIDING_KEY = {...structuredClone(SYNTHETIC_BATTERY_KEY), items: {...structuredClone(SYNTHETIC_BATTERY_KEY.items), r1: {answer: 17570, tolerance: 0.005}}};

function harness() {
  const db = database();
  const env = {ASSESSMENT_DB: db, ALLOW_ADMIN_KEY_LOGIN: 'true', ASSESSMENT_ADMIN_KEY: 'synthetic-admin', ASSESSMENT_ID_HASH_KEY: 'synthetic-key-with-at-least32-characters-for-tests', ASSESSMENT_PII_KEY: btoa('0'.repeat(32))};
  function seed(slug, payload, key) {
    const at = new Date().toISOString();
    db.sqlite.prepare('INSERT INTO assessment_definitions VALUES (?,?,?,?,600,?,?,?,?)').run(slug, slug, 'Talent Tree', 'Synthetic assessment', slug + '-v', 'published', at, at);
    db.sqlite.prepare('INSERT INTO assessment_versions VALUES (?,?,?,?,?,?,?,?)').run(slug + '-v', slug, 'v1', JSON.stringify(payload), JSON.stringify(key), 'battery-v2', at, at);
  }
  async function call(path, data, cookie, admin = false) {
    const response = await onRequest({env, request: new Request(origin + '/api/assessment/' + path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {Origin: origin, ...(cookie ? {Cookie: cookie} : {}), ...(admin ? {'x-tt-assessment-admin': '1'} : {}), 'CF-Connecting-IP': '192.0.2.5'},
      body: data === undefined ? undefined : JSON.stringify(data),
    })});
    const text = await response.text();
    return {status: response.status, text, data: JSON.parse(text), cookie: response.headers.get('set-cookie')?.split(';')[0]};
  }
  return {db, env, seed, call};
}

test('catalogue reports prep as available for a clean battery and never returns prep or key content', async () => {
  const t = harness();
  t.seed('ap-clerk-v2', SYNTHETIC_BATTERY, SYNTHETIC_BATTERY_KEY);
  const catalog = await t.call('catalog?slug=ap-clerk-v2');
  assert.equal(catalog.status, 200);
  assert.equal(catalog.data[0].prep_available, true);
  assert.doesNotMatch(catalog.text, /scoring|answer|explanation|brushUp|Fynbos|tolerance|17570/);
  const listing = await t.call('catalog');
  assert.equal(listing.data.find(item => item.slug === 'ap-clerk-v2').prep_available, true);
});

test('catalogue hides prep when the published key collides with it', async () => {
  const t = harness();
  t.seed('ap-clerk-v1', SYNTHETIC_BATTERY, COLLIDING_KEY);
  const warn = console.warn; const logged = [];
  console.warn = (...args) => logged.push(args.join(' '));
  try {
    const catalog = await t.call('catalog?slug=ap-clerk-v1');
    assert.equal(catalog.data[0].prep_available, false);
  } finally { console.warn = warn; }
  assert.deepEqual(logged, ['assessment prep hidden ap-clerk-v1'], 'logged with the slug only');
});

test('a slug without prep carries no prep_available field', async () => {
  const t = harness();
  t.seed('synthetic-battery', SYNTHETIC_BATTERY, SYNTHETIC_BATTERY_KEY);
  const catalog = await t.call('catalog?slug=synthetic-battery');
  assert.equal(Object.hasOwn(catalog.data[0], 'prep_available'), false);
});

test('a draft that collides with its preparation content cannot be published', async () => {
  const t = harness();
  const login = await t.call('admin/login', {key: t.env.ASSESSMENT_ADMIN_KEY});
  const draft = await t.call('admin/draft', {slug: 'ap-clerk-v9', client_name: 'Talent Tree', title: 'Synthetic payable assessment', question_payload: SYNTHETIC_BATTERY, scoring_key: COLLIDING_KEY}, login.cookie, true);
  assert.equal(draft.status, 200, draft.text);
  const publish = await t.call('admin/publish', {version_id: draft.data.version_id, content_approved: true, privacy_approved: true, approval_reference: 'Synthetic test only'}, login.cookie, true);
  assert.equal(publish.status, 400);
  assert.match(publish.data.message, /Preparation content overlaps this assessment/);
  const clean = await t.call('admin/draft', {slug: 'ap-clerk-v8', client_name: 'Talent Tree', title: 'Synthetic payable assessment', question_payload: SYNTHETIC_BATTERY, scoring_key: SYNTHETIC_BATTERY_KEY}, login.cookie, true);
  const ok = await t.call('admin/publish', {version_id: clean.data.version_id, content_approved: true, privacy_approved: true, approval_reference: 'Synthetic test only'}, login.cookie, true);
  assert.equal(ok.status, 200, ok.text);
});

test('a published battery that collides with prep still starts: prep never blocks a candidate', async () => {
  const t = harness();
  t.seed('ap-clerk-v1', SYNTHETIC_BATTERY, COLLIDING_KEY);
  const warn = console.warn; console.warn = () => {};
  try {
    const started = await t.call('start', {assessment_slug: 'ap-clerk-v1', first_name: 'Synthetic', surname: 'Candidate', email: 'prep@example.invalid', consent_acknowledged: true, integrity_statement_version: INTEGRITY_STATEMENT_VERSION, ...screeningFixture()});
    assert.equal(started.status, 200, started.text);
  } finally { console.warn = warn; }
});
