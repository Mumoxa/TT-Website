/* Staff sign-in API (functions/lib/staff-auth.js).
   GET  /api/staff/session  -> { signedIn, email?, key_login_enabled }
   POST /api/staff/code     { email }  emails a one-time code to an @talenttree.co.za address
   POST /api/staff/verify   { code }   exchanges the code for an encrypted 8-hour session cookie
   POST /api/staff/logout              revokes the session
   Every POST must be same-origin and carry x-tt-staff: 1 (cookies are SameSite=Strict as well). */
import { apiJson, failure, requestJson, sameOrigin } from '../../lib/assessment-core.js';
import { requestCode, verifyCode, staffSession, signOut, keyLoginEnabled, staffConfigured, StaffAuthError } from '../../lib/staff-auth.js';

const HEADERS = { 'X-Robots-Tag': 'noindex, nofollow' };

function withCookies(body, status, cookies) {
  const response = apiJson(body, status, HEADERS);
  for (const cookie of cookies) response.headers.append('Set-Cookie', cookie);
  return response;
}

export async function onRequest(context) {
  const { request, env } = context;
  const operation = new URL(request.url).pathname.replace(/^\/api\/staff\/?/, '').replace(/\/+$/, '');
  const db = env.ASSESSMENT_DB;
  try {
    if (operation === 'session' && request.method === 'GET') {
      const s = await staffSession(request, env, db);
      return apiJson({ ok: true, signedIn: s.ok, ...(s.ok ? { email: s.email } : {}), configured: staffConfigured(env) && Boolean(db), key_login_enabled: keyLoginEnabled(env) }, 200, HEADERS);
    }
    if (request.method !== 'POST') return failure('Not found.', 404);
    if (!sameOrigin(request) || request.headers.get('x-tt-staff') !== '1') return failure('Cross-site request blocked.', 403);
    if (!db) return failure('Staff sign-in is not configured on this deployment.', 503);

    if (operation === 'code') {
      const data = await requestJson(request);
      const { email, cookie } = await requestCode({ request, env, db, emailInput: data?.email });
      return withCookies({ ok: true, email }, 200, [cookie]);
    }
    if (operation === 'verify') {
      const data = await requestJson(request);
      const { email, cookies } = await verifyCode({ request, env, db, codeInput: data?.code });
      return withCookies({ ok: true, email }, 200, cookies);
    }
    if (operation === 'logout') return withCookies({ ok: true }, 200, [await signOut(request, env, db)]);
    return failure('Not found.', 404);
  } catch (error) {
    if (error instanceof StaffAuthError) return apiJson({ ok: false, message: error.message }, error.status, error.status === 429 ? { ...HEADERS, 'Retry-After': '900' } : HEADERS);
    if (error?.message === 'Request too large.' || error?.message === 'Invalid JSON.') return failure(error.message, 400);
    console.error('staff_auth_error', String(error?.name || 'Error'));
    return failure('Sign-in could not be completed. Try again.', 500);
  }
}
