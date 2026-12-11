/* Staff sign-in: one-time code emailed to an @talenttree.co.za address. One session covers both internal tools
   (/admin/assessments and /admin/offers).

   Security model
   - Only addresses ending exactly in @talenttree.co.za may request a code. The code is proof of mailbox access.
   - Code: 6 digits, uniformly random, valid 10 minutes, single use, at most 5 wrong tries.
   - The pending sign-in and the session are AES-256-GCM encrypted, authenticated cookies (HttpOnly, Secure,
     SameSite=Strict). The browser cannot read or change them; the email address inside is not visible.
   - The code itself is never stored, only an HMAC of it bound to its challenge id, inside the encrypted cookie.
   - Keys are derived with HKDF from STAFF_AUTH_SECRET, or from ASSESSMENT_ADMIN_KEY when that is not set.
     Separate keys for each purpose. Rotating the secret signs everyone out.
   - Single use, wrong-try limits, request throttling and sign-out revocation are recorded in the assessment
     database's existing audit_events table (no new table). Only hashed identifiers are stored there.
   - The emailed code travels in plain text inside the email (as every emailed code does); it is short-lived,
     single use and useless without the encrypted challenge cookie held by the browser that requested it. */

export const STAFF_DOMAIN = 'talenttree.co.za';
export const CODE_TTL_MS = 10 * 60 * 1000;
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const MAX_WRONG_CODES = 5;
export const CHALLENGE_COOKIE = 'tt_staff_challenge';
export const SESSION_COOKIE = 'tt_staff_session';
const WINDOW_MS = 15 * 60 * 1000;
const LIMITS = { code_email: 5, code_source: 10, verify_source: 30 };

const enc = new TextEncoder();
const dec = new TextDecoder();

export class StaffAuthError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function keyLoginEnabled(env) { return String(env?.ALLOW_ADMIN_KEY_LOGIN || '').toLowerCase() === 'true'; }
export function staffConfigured(env) { return Boolean(env?.STAFF_AUTH_SECRET || env?.ASSESSMENT_ADMIN_KEY); }

/** Lower-cased address if it is exactly <local>@talenttree.co.za, otherwise null. */
export function staffEmail(value) {
  if (typeof value !== 'string' || value.length > 254) return null;
  const email = value.trim().toLowerCase();
  const match = /^([a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?)@([a-z0-9.-]+)$/.exec(email);
  if (!match || match[2] !== STAFF_DOMAIN || match[1].includes('..')) return null;
  return email;
}

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (text) => {
  const s = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
};
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function keys(env) {
  const secret = env.STAFF_AUTH_SECRET || env.ASSESSMENT_ADMIN_KEY;
  if (!secret) throw new StaffAuthError('Staff sign-in is not configured on this deployment.', 503);
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey']);
  const derive = (info, algorithm, usages) => crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('tt-staff-auth'), info: enc.encode(info) }, base, algorithm, false, usages);
  const [sealKey, macKey] = await Promise.all([
    derive('cookie-seal-v1', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']),
    derive('code-mac-v1', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']),
  ]);
  return { sealKey, macKey };
}

/* Authenticated encryption; `purpose` is bound as additional data so a challenge can never be used as a session. */
export async function seal(env, purpose, value) {
  const { sealKey } = await keys(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(purpose) }, sealKey, enc.encode(JSON.stringify(value)));
  return b64u(iv) + '.' + b64u(new Uint8Array(data));
}
export async function unseal(env, purpose, token) {
  if (typeof token !== 'string' || token.length > 2048 || !/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{20,}$/.test(token)) return null;
  try {
    const { sealKey } = await keys(env);
    const [iv, data] = token.split('.');
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv), additionalData: enc.encode(purpose) }, sealKey, unb64u(data));
    return JSON.parse(dec.decode(plain));
  } catch { return null; }
}

async function codeMac(env, challengeId, code) {
  const { macKey } = await keys(env);
  return hex(await crypto.subtle.sign('HMAC', macKey, enc.encode(challengeId + ':' + code)));
}
const sha = async (text) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Six digits, uniform (rejection sampling avoids modulo bias). */
export function newCode() {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

export function readCookie(request, name) {
  const part = (request.headers.get('Cookie') || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(name + '='));
  return part ? part.slice(name.length + 1) : '';
}
const secureFlag = (request) => (new URL(request.url).protocol === 'https:' ? '; Secure' : '');
export const challengeCookie = (request, value) => `${CHALLENGE_COOKIE}=${value}; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=${CODE_TTL_MS / 1000}${secureFlag(request)}`;
export const clearChallengeCookie = (request) => `${CHALLENGE_COOKIE}=; Path=/api/staff; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag(request)}`;
export const sessionCookie = (request, value) => `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_MS / 1000}${secureFlag(request)}`;
export const clearSessionCookie = (request) => `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag(request)}`;

/* ---- persistence in audit_events (existing table) ------------------------------------------------------ */
async function record(db, actorType, actorId, eventType) {
  await db.prepare('INSERT INTO audit_events (id, actor_type, actor_id, event_type, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), actorType, actorId, eventType, new Date().toISOString()).run();
}
async function count(db, actorId, eventType, sinceMs) {
  const row = await db.prepare('SELECT count(*) AS n FROM audit_events WHERE actor_id=? AND event_type=? AND created_at>?')
    .bind(actorId, eventType, new Date(sinceMs).toISOString()).first();
  return Number(row?.n || 0);
}
/* Atomic "insert if under the limit" so parallel requests cannot overshoot. */
async function throttle(db, actorId, eventType, limit) {
  const cutoff = new Date(Date.now() - WINDOW_MS).toISOString();
  const res = await db.prepare(
    'INSERT INTO audit_events (id,actor_type,actor_id,event_type,created_at) ' +
    'SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM audit_events WHERE actor_id=? AND event_type=? AND created_at>?) < ?'
  ).bind(crypto.randomUUID(), 'system', actorId, eventType, new Date().toISOString(), actorId, eventType, cutoff, limit).run();
  if (!res?.meta?.changes) throw new StaffAuthError('Too many attempts. Wait 15 minutes and try again.', 429);
}
const sourceOf = (request) => request.headers.get('CF-Connecting-IP') || 'local';

/* ---- email --------------------------------------------------------------------------------------------- */
export function codeEmail(code) {
  const minutes = CODE_TTL_MS / 60000;
  const text = `Your Talent Tree staff sign-in code is ${code}.\n\nIt expires in ${minutes} minutes and works once, only in the browser where you asked for it.\n\nIf you did not try to sign in, ignore this email. Nobody can sign in without this code.\n\nTalent Tree`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Inter,Arial,Helvetica,sans-serif;color:#0e2a3a;">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fbf9f4;border-top:3px solid #006da3;">`
    + `<tr><td style="padding:28px 28px 8px;font:500 22px/1.2 Georgia,'Times New Roman',serif;">Staff sign-in code</td></tr>`
    + `<tr><td style="padding:8px 28px;font-size:14px;line-height:1.6;">Enter this code on the Talent Tree staff sign-in page.</td></tr>`
    + `<tr><td style="padding:12px 28px;"><div style="font:700 32px/1 ui-monospace,Consolas,monospace;letter-spacing:8px;color:#071f2d;">${code}</div></td></tr>`
    + `<tr><td style="padding:8px 28px 28px;font-size:13px;line-height:1.6;color:#4f6b7a;">It expires in ${minutes} minutes and works once, only in the browser where you asked for it. If you did not try to sign in, ignore this email.</td></tr>`
    + `</table></td></tr></table></body></html>`;
  return { subject: 'Your Talent Tree staff sign-in code', text, html };
}

async function sendCode(env, email, code, fetchImpl) {
  if (!env.RESEND_API_KEY || !env.ASSESSMENT_FROM_EMAIL) throw new StaffAuthError('Email sign-in is not configured on this deployment.', 503);
  const message = codeEmail(code);
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.ASSESSMENT_FROM_EMAIL, to: [email], subject: message.subject, text: message.text, html: message.html }),
  });
  if (!res.ok) {
    console.error('staff_code_email_failed', res.status);
    throw new StaffAuthError('The code could not be sent. Try again in a minute.', 502);
  }
}

/* ---- the three operations ------------------------------------------------------------------------------ */
export async function requestCode({ request, env, db, emailInput, fetchImpl = fetch }) {
  const email = staffEmail(emailInput);
  if (!email) throw new StaffAuthError(`Use your @${STAFF_DOMAIN} email address.`, 403);
  await keys(env); // configuration check before throttling
  const emailKey = await sha('staff-email:' + email);
  await throttle(db, await sha('staff-source:' + sourceOf(request)), 'staff.rate.code_source', LIMITS.code_source);
  await throttle(db, emailKey, 'staff.rate.code_email', LIMITS.code_email);
  const code = newCode();
  const challengeId = crypto.randomUUID();
  const value = await seal(env, 'challenge', { v: 1, id: challengeId, email, mac: await codeMac(env, challengeId, code), exp: Date.now() + CODE_TTL_MS });
  await sendCode(env, email, code, fetchImpl);
  await record(db, 'admin', emailKey, 'staff.code_sent');
  return { email, cookie: challengeCookie(request, value) };
}

export async function verifyCode({ request, env, db, codeInput }) {
  await throttle(db, await sha('staff-source:' + sourceOf(request)), 'staff.rate.verify_source', LIMITS.verify_source);
  const challenge = await unseal(env, 'challenge', readCookie(request, CHALLENGE_COOKIE));
  if (!challenge || challenge.v !== 1 || !(challenge.exp > Date.now())) throw new StaffAuthError('This code has expired. Ask for a new one.', 401);
  const code = String(codeInput ?? '').replace(/\s+/g, '');
  const challengeKey = await sha('staff-challenge:' + challenge.id);
  if (await count(db, challengeKey, 'staff.code_used', 0)) throw new StaffAuthError('This code has already been used. Ask for a new one.', 401);
  const wrong = await count(db, challengeKey, 'staff.code_failed', 0);
  if (wrong >= MAX_WRONG_CODES) throw new StaffAuthError('Too many wrong codes. Ask for a new one.', 401);
  if (!/^\d{6}$/.test(code) || !sameText(await codeMac(env, challenge.id, code), challenge.mac)) {
    await record(db, 'system', challengeKey, 'staff.code_failed');
    const left = MAX_WRONG_CODES - wrong - 1;
    throw new StaffAuthError(left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Ask for a new one.', 401);
  }
  // Single use: the conditional insert succeeds for exactly one request, even if two arrive together.
  const used = await db.prepare(
    'INSERT INTO audit_events (id,actor_type,actor_id,event_type,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM audit_events WHERE actor_id=? AND event_type=?)'
  ).bind(crypto.randomUUID(), 'system', challengeKey, 'staff.code_used', new Date().toISOString(), challengeKey, 'staff.code_used').run();
  if (!used?.meta?.changes) throw new StaffAuthError('This code has already been used. Ask for a new one.', 401);
  const now = Date.now();
  const session = await seal(env, 'session', { v: 1, sid: crypto.randomUUID(), email: challenge.email, iat: now, exp: now + SESSION_TTL_MS });
  await record(db, 'admin', await sha('staff-email:' + challenge.email), 'staff.signed_in');
  return { email: challenge.email, cookies: [sessionCookie(request, session), clearChallengeCookie(request)] };
}

/** { ok: true, email, sid } for a live, unrevoked staff session; { ok: false } otherwise. Never throws. */
export async function staffSession(request, env, db = env?.ASSESSMENT_DB) {
  try {
    if (!staffConfigured(env)) return { ok: false };
    const s = await unseal(env, 'session', readCookie(request, SESSION_COOKIE));
    if (!s || s.v !== 1 || !(s.exp > Date.now()) || !(s.iat <= Date.now()) || !staffEmail(s.email)) return { ok: false };
    if (!db) return { ok: false };
    if (await count(db, await sha('staff-session:' + s.sid), 'staff.signed_out', 0)) return { ok: false };
    return { ok: true, email: s.email, sid: s.sid };
  } catch { return { ok: false }; }
}

export async function signOut(request, env, db) {
  const s = await staffSession(request, env, db);
  if (s.ok) {
    await record(db, 'admin', await sha('staff-session:' + s.sid), 'staff.signed_out');
  }
  return clearSessionCookie(request);
}
