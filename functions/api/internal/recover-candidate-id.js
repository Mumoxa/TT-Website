import { decryptPrivate } from '../../lib/candidate-privacy.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, max-age=0',
    'x-robots-tag': 'noindex, nofollow',
  },
});

async function tokenMatches(provided, expected) {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const a = new Uint8Array(left);
  const b = new Uint8Array(right);
  let mismatch = a.length ^ b.length;
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) mismatch |= a[index] ^ b[index];
  return mismatch === 0;
}

async function recover({ request, env }) {
  const url = new URL(request.url);
  const provided = request.headers.get('x-recovery-token') || url.searchParams.get('token') || '';
  if (!await tokenMatches(provided, env.CANDIDATE_ID_RECOVERY_TOKEN)) return json({ error: 'Not found' }, 404);

  const row = await env.ASSESSMENT_DB.prepare(
    `SELECT c.id AS candidate_id, c.first_name, c.surname, c.id_number_encrypted,
            a.id AS attempt_id
       FROM candidates c
       LEFT JOIN attempts a ON a.id = (
         SELECT a2.id FROM attempts a2
          WHERE a2.candidate_id = c.id
          ORDER BY a2.started_at_ms DESC LIMIT 1
       )
      WHERE c.id = ? LIMIT 1`
  ).bind('9cd867ef-3c1f-4f65-bc7b-cb7a3b081d58').first();

  if (!row?.id_number_encrypted) return json({ error: 'Candidate identity unavailable' }, 404);

  const idNumber = await decryptPrivate(env, row.id_number_encrypted);
  if (!/^\d{13}$/.test(idNumber)) return json({ error: 'Recovered identity failed validation' }, 500);

  await env.ASSESSMENT_DB.prepare(
    `INSERT INTO audit_events
       (id, actor_type, actor_id, attempt_id, event_type, safe_metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    'owner_authorized_recovery',
    'christo-crafford',
    row.attempt_id || null,
    'candidate_id_recovered_for_offer',
    JSON.stringify({ candidate_id: row.candidate_id, purpose: 'employment_offer', id_masked: idNumber.slice(0, 6) + '***' + idNumber.slice(-4) }),
    new Date().toISOString(),
  ).run();

  return json({ first_name: row.first_name, surname: row.surname, id_number: idNumber });
}

export const onRequestPost = recover;
export const onRequestGet = recover;
