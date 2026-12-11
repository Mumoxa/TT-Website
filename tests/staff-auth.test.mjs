import {test} from 'node:test';
import assert from 'node:assert/strict';
import {onRequest as staffApi} from '../functions/api/staff/[[path]].js';
import {onRequest as assessmentApi} from '../functions/api/assessment/[[path]].js';
import {onRequest as offersSession} from '../functions/api/admin/session.js';
import {onRequest as offersLogin} from '../functions/api/admin/login.js';
import {staffEmail, newCode, seal, CODE_TTL_MS, MAX_WRONG_CODES} from '../functions/lib/staff-auth.js';
import {sessionValue} from '../functions/lib/admin.js';
import {database} from './helpers/assessment-db.mjs';

/* Staff sign-in: emailed one-time code for @talenttree.co.za, one encrypted session for both admin tools. */
const origin = 'https://talenttree.example';

function setup(extra = {}) {
  const db = database();
  const env = {ASSESSMENT_DB: db, ASSESSMENT_ADMIN_KEY: 'synthetic-assessment-key', ADMIN_KEY: 'synthetic-offers-key',
    RESEND_API_KEY: 're_synthetic', ASSESSMENT_FROM_EMAIL: 'Talent Tree <noreply@talenttree.example>', ...extra};
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sent.push(JSON.parse(init.body));
    return new Response('{"id":"synthetic"}', {status: 200});
  };
  const restore = () => { globalThis.fetch = realFetch; };
  let ip = '192.0.2.10';
  async function staff(path, {body, cookie, headers = {}, method = body === undefined && path === 'session' ? 'GET' : 'POST'} = {}) {
    const response = await staffApi({env, request: new Request(`${origin}/api/staff/${path}`, {
      method, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      headers: {Origin: origin, 'x-tt-staff': '1', 'CF-Connecting-IP': ip, ...(cookie ? {Cookie: cookie} : {}), ...headers},
    })});
    return {status: response.status, data: await response.json(), cookies: response.headers.getSetCookie()};
  }
  const lastCode = () => /\b(\d{6})\b/.exec(sent.at(-1).text)[1];
  const cookieValue = (cookies, name) => cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=')) || '';
  return {db, env, sent, restore, staff, lastCode, cookieValue, setIp: (v) => { ip = v; }};
}

async function signIn(t, email = 'Christo@TalentTree.co.za') {
  const asked = await t.staff('code', {body: {email}});
  assert.equal(asked.status, 200, JSON.stringify(asked.data));
  const challenge = t.cookieValue(asked.cookies, 'tt_staff_challenge');
  const verified = await t.staff('verify', {body: {code: t.lastCode()}, cookie: challenge});
  assert.equal(verified.status, 200, JSON.stringify(verified.data));
  return {challenge, session: t.cookieValue(verified.cookies, 'tt_staff_session'), verified};
}

const assessmentSession = async (env, cookie) => (await assessmentApi({env, request: new Request(origin + '/api/assessment/admin/session', {headers: {Origin: origin, ...(cookie ? {Cookie: cookie} : {})}})})).status;
const offerSession = async (env, cookie) => (await offersSession({env, request: new Request(origin + '/api/admin/session', {headers: cookie ? {Cookie: cookie} : {}})})).status;

test('only exact @talenttree.co.za addresses are staff', () => {
  assert.equal(staffEmail('  Christo@TalentTree.co.za '), 'christo@talenttree.co.za');
  assert.equal(staffEmail('a.b+x@talenttree.co.za'), 'a.b+x@talenttree.co.za');
  for (const bad of ['someone@gmail.com', 'x@talenttree.co.za.evil.example', 'x@sub.talenttree.co.za', 'x@talenttree.co', 'a..b@talenttree.co.za',
    '@talenttree.co.za', 'x@TALENTTREE.co.za@evil.example', 42, null]) {
    assert.equal(staffEmail(bad), null, String(bad));
  }
});

test('codes are six digits', () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^\d{6}$/);
});

test('a staff address gets an emailed code and one encrypted session opens both admin tools', async () => {
  const t = setup();
  try {
    const {session, verified} = await signIn(t);
    assert.equal(t.sent.length, 1);
    assert.deepEqual(t.sent[0].to, ['christo@talenttree.co.za']);
    assert.doesNotMatch(t.sent[0].subject, /\d{6}/, 'the code is not in the subject line');
    assert.equal(verified.data.email, 'christo@talenttree.co.za');
    const sessionHeader = verified.cookies.find((c) => c.startsWith('tt_staff_session='));
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/']) assert.ok(sessionHeader.includes(flag), flag);
    assert.ok(verified.cookies.some((c) => c.startsWith('tt_staff_challenge=;') && c.includes('Max-Age=0')), 'challenge cleared');
    // Encrypted: neither the address nor anything readable is in the cookie.
    assert.doesNotMatch(decodeURIComponent(session), /christo|talenttree/i);
    assert.equal(await assessmentSession(t.env, session), 200);
    assert.equal(await offerSession(t.env, session), 200);
    const state = await t.staff('session', {cookie: session});
    assert.deepEqual([state.data.signedIn, state.data.email, state.data.key_login_enabled], [true, 'christo@talenttree.co.za', false]);
    // Nothing identifying is stored in the audit table.
    const stored = JSON.stringify(t.db.sqlite.prepare("SELECT * FROM audit_events WHERE event_type LIKE 'staff.%'").all());
    assert.doesNotMatch(stored, /christo|talenttree|\b\d{6}\b(?![0-9a-f])/i);
  } finally { t.restore(); }
});

test('other addresses get no email and no access', async () => {
  const t = setup();
  try {
    const res = await t.staff('code', {body: {email: 'someone@gmail.com'}});
    assert.equal(res.status, 403);
    assert.match(res.data.message, /@talenttree\.co\.za/);
    assert.equal(t.sent.length, 0);
    assert.equal(await assessmentSession(t.env, ''), 401);
    assert.equal(await offerSession(t.env, ''), 401);
  } finally { t.restore(); }
});

test('a code works once, expires, and locks after five wrong tries', async () => {
  const t = setup();
  try {
    const {challenge} = await signIn(t);
    const again = await t.staff('verify', {body: {code: t.lastCode()}, cookie: challenge});
    assert.equal(again.status, 401);
    assert.match(again.data.message, /already been used/);

    await t.staff('code', {body: {email: 'christo@talenttree.co.za'}}).then(async (asked) => {
      const c = t.cookieValue(asked.cookies, 'tt_staff_challenge');
      const right = t.lastCode();
      const wrong = right === '000000' ? '111111' : '000000';
      for (let i = 1; i <= MAX_WRONG_CODES; i++) {
        const r = await t.staff('verify', {body: {code: wrong}, cookie: c});
        assert.equal(r.status, 401);
        if (i < MAX_WRONG_CODES) assert.match(r.data.message, new RegExp(`${MAX_WRONG_CODES - i} tr`));
      }
      const locked = await t.staff('verify', {body: {code: right}, cookie: c});
      assert.equal(locked.status, 401);
      assert.match(locked.data.message, /Too many wrong codes/);
    });

    const expired = 'tt_staff_challenge=' + await seal(t.env, 'challenge', {v: 1, id: crypto.randomUUID(), email: 'christo@talenttree.co.za', mac: 'x', exp: Date.now() - 1});
    assert.match((await t.staff('verify', {body: {code: '123456'}, cookie: expired})).data.message, /expired/);
    assert.ok(CODE_TTL_MS === 10 * 60 * 1000);
  } finally { t.restore(); }
});

test('tampered, swapped or foreign cookies are refused', async () => {
  const t = setup();
  try {
    const {session} = await signIn(t);
    const [name, value] = session.split('=');
    const flipped = name + '=' + value.slice(0, -2) + (value.endsWith('A') ? 'B' : 'A') + value.slice(-1);
    assert.equal(await assessmentSession(t.env, flipped), 401);
    // A session cannot be used as a challenge (purpose is bound into the encryption).
    const asChallenge = 'tt_staff_challenge=' + value;
    assert.equal((await t.staff('verify', {body: {code: '123456'}, cookie: asChallenge})).status, 401);
    // A cookie sealed under a different secret is useless here.
    const other = setup({ASSESSMENT_ADMIN_KEY: 'a-different-deployment-secret'});
    other.restore();
    assert.equal(await assessmentSession(other.env, session), 401);
    // Expired session.
    const old = 'tt_staff_session=' + await seal(t.env, 'session', {v: 1, sid: crypto.randomUUID(), email: 'christo@talenttree.co.za', iat: Date.now() - 9e7, exp: Date.now() - 1});
    assert.equal(await assessmentSession(t.env, old), 401);
  } finally { t.restore(); }
});

test('signing out revokes the session everywhere', async () => {
  const t = setup();
  try {
    const {session} = await signIn(t);
    const out = await t.staff('logout', {cookie: session});
    assert.equal(out.status, 200);
    assert.ok(out.cookies.some((c) => c.startsWith('tt_staff_session=;') && c.includes('Max-Age=0')));
    assert.equal(await assessmentSession(t.env, session), 401, 'a copied cookie stops working');
    assert.equal(await offerSession(t.env, session), 401);
  } finally { t.restore(); }
});

test('cross-site requests and requests without the staff header are refused', async () => {
  const t = setup();
  try {
    assert.equal((await t.staff('code', {body: {email: 'christo@talenttree.co.za'}, headers: {Origin: 'https://evil.example'}})).status, 403);
    assert.equal((await t.staff('code', {body: {email: 'christo@talenttree.co.za'}, headers: {'x-tt-staff': ''}})).status, 403);
    assert.equal(t.sent.length, 0);
  } finally { t.restore(); }
});

test('code requests are throttled per address and per source', async () => {
  const t = setup();
  try {
    for (let i = 0; i < 5; i++) assert.equal((await t.staff('code', {body: {email: 'christo@talenttree.co.za'}})).status, 200);
    const sixth = await t.staff('code', {body: {email: 'christo@talenttree.co.za'}});
    assert.equal(sixth.status, 429);
    assert.equal(t.sent.length, 5);
    t.setIp('192.0.2.77');
    for (let i = 0; i < 10; i++) await t.staff('code', {body: {email: `user${i}@talenttree.co.za`}});
    assert.equal((await t.staff('code', {body: {email: 'other@talenttree.co.za'}})).status, 429);
  } finally { t.restore(); }
});

test('missing email configuration is reported, not hidden', async () => {
  const t = setup({RESEND_API_KEY: undefined});
  try {
    const res = await t.staff('code', {body: {email: 'christo@talenttree.co.za'}});
    assert.equal(res.status, 503);
    assert.match(res.data.message, /not configured/);
  } finally { t.restore(); }
});

test('the shared keys are switched off unless the emergency switch is on', async () => {
  const t = setup();
  try {
    const assessmentKey = await assessmentApi({env: t.env, request: new Request(origin + '/api/assessment/admin/login', {method: 'POST', headers: {Origin: origin, 'CF-Connecting-IP': '192.0.2.5'}, body: JSON.stringify({key: t.env.ASSESSMENT_ADMIN_KEY})})});
    assert.equal(assessmentKey.status, 403);
    const offersKey = await offersLogin({env: t.env, request: new Request(origin + '/api/admin/login', {method: 'POST', body: JSON.stringify({key: t.env.ADMIN_KEY})})});
    assert.equal(offersKey.status, 403);
    // A key cookie minted earlier no longer opens the offers tool.
    const oldOfferCookie = 'tt_offer_admin=' + await sessionValue(t.env.ADMIN_KEY);
    assert.equal(await offerSession(t.env, oldOfferCookie), 401);

    const on = setup({ALLOW_ADMIN_KEY_LOGIN: 'true'});
    on.restore();
    assert.equal(await offerSession(on.env, oldOfferCookie), 200);
    const login = await assessmentApi({env: on.env, request: new Request(origin + '/api/assessment/admin/login', {method: 'POST', headers: {Origin: origin, 'CF-Connecting-IP': '192.0.2.6'}, body: JSON.stringify({key: on.env.ASSESSMENT_ADMIN_KEY})})});
    assert.equal(login.status, 200);
  } finally { t.restore(); }
});
