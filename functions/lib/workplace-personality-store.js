// P01 persistence layer for the AP/AR attempt model. Not an HTTP API: the assessment route
// (functions/api/assessment/[[path]].js) checks the feature gate, session ownership and notice first.
import {encryptId, decryptPrivate, identityHash} from './candidate-privacy.js';
import {VERSION, normalizePersonalityAnswers, scorePersonality, personalitySpec} from './hpi-personality.js';

import {PERSONALITY_NOTICE_VERSION} from '../../src/assessments/personality-notice.js';
export const NOTICE_VERSION = PERSONALITY_NOTICE_VERSION;
const iso = () => new Date().toISOString();
const pack = async (env, value) => 'enc:' + await encryptId(env, JSON.stringify(value));
async function unpack(env, value) {
  if (typeof value !== 'string' || !value.startsWith('enc:')) throw new Error('Personality content unavailable.');
  return JSON.parse(await decryptPrivate(env, value.slice(4)));
}

// Hash scope includes both the AP/AR definition and form version. The caller must
// validate the ID with validateIdNumber before calling this helper.
export const personalityIdentityHash = (env, definitionId, idNumber) => identityHash(env, `${definitionId}:${VERSION}`, idNumber);

export async function createPersonalityAttempt(env, {attemptId, candidateId, identityHash: hash, noticeVersion, formVersion = VERSION}) {
  if (noticeVersion !== NOTICE_VERSION || !/^[a-f0-9]{64}$/.test(hash || '')) return {error:'invalid'};
  // Reject missing encryption configuration before creating a draft.
  await pack(env, {});
  const db = env.ASSESSMENT_DB, at = iso(), auditId = crypto.randomUUID(), mutation = crypto.randomUUID();
  const [inserted] = await db.batch([
    db.prepare("INSERT INTO workplace_personality_attempts (attempt_id,candidate_id,identity_hash,form_version,notice_version,created_at,updated_at,mutation_id) SELECT a.id,a.candidate_id,?,?,?,?,?,? FROM attempts a WHERE a.id=? AND a.candidate_id=? AND a.status='active' ON CONFLICT DO NOTHING")
      .bind(hash, formVersion, noticeVersion, at, at, mutation, attemptId, candidateId),
    db.prepare("INSERT INTO audit_events (id,actor_type,actor_id,attempt_id,event_type,safe_metadata_json,created_at) SELECT ?,'candidate',candidate_id,attempt_id,'wpp.started',?,? FROM workplace_personality_attempts WHERE attempt_id=? AND mutation_id=?")
      .bind(auditId, JSON.stringify({form_version:formVersion,notice_version:noticeVersion}), at, attemptId, mutation),
  ]);
  return inserted.meta?.changes === 1 ? {ok:true,revision:0} : {error:'unavailable'};
}

// Server validates the session and passes its bound candidate and attempt IDs. This
// layer never returns a result to the candidate; scores are only read by the recruiter
// notification path once that path has been implemented and authorised.
// spec comes from the attempt's own private version (personalitySpec): its form version and reasoning keys.
export async function writePersonalityAttempt(env, {attemptId, candidateId, revision, answers: input, submit = false, spec = null}) {
  const formVersion = spec?.formVersion || VERSION;
  if (!Number.isSafeInteger(revision) || revision < 0) return {error:'invalid'};
  const db=env.ASSESSMENT_DB;
  const row=await db.prepare('SELECT status,revision,form_version FROM workplace_personality_attempts WHERE attempt_id=? AND candidate_id=?').bind(attemptId,candidateId).first();
  if (!row) return {error:'unavailable'};
  if (row.status !== 'draft' || row.revision !== revision || row.form_version !== formVersion) return {error:'conflict'};
  let answers;
  try { answers=normalizePersonalityAnswers(input, spec); } catch { return {error:'invalid'}; }
  if (submit && !Object.values(answers).some(value => value !== null)) return {error:'empty'};
  // Owner decision 2026-12-01: every one of the 50 statements must be answered before a candidate submits,
  // because a dimension with any blank cannot be reported. Reasoning questions may stay blank. A draft that
  // closes at the time limit is still scored with whatever was saved (finalizeClosedPersonalityDrafts).
  if (submit && Array.from({length: 50}, (_, i) => answers['b' + (i + 1)]).some(value => value == null)) return {error:'incomplete'};
  const encryptedAnswers=await pack(env, answers);
  const encryptedResult=submit ? await pack(env, scorePersonality(answers, spec)) : null;
  const at=iso(), mutation=crypto.randomUUID(), event=submit?'wpp.submitted':'wpp.saved';
  const [updated]=await db.batch([
    db.prepare("UPDATE workplace_personality_attempts SET answers_encrypted=?,result_encrypted=?,status=?,revision=revision+1,mutation_id=?,updated_at=?,submitted_at=? WHERE attempt_id=? AND candidate_id=? AND status='draft' AND revision=? AND form_version=? AND EXISTS (SELECT 1 FROM attempts a WHERE a.id=workplace_personality_attempts.attempt_id AND a.candidate_id=workplace_personality_attempts.candidate_id AND a.status='active')")
      .bind(encryptedAnswers,encryptedResult,submit?'submitted':'draft',mutation,at,submit?at:null,attemptId,candidateId,revision,formVersion),
    db.prepare("INSERT INTO audit_events (id,actor_type,actor_id,attempt_id,event_type,safe_metadata_json,created_at) SELECT ?,'candidate',candidate_id,attempt_id,?,?,? FROM workplace_personality_attempts WHERE attempt_id=? AND mutation_id=?")
      .bind(crypto.randomUUID(),event,JSON.stringify({form_version:formVersion}),at,attemptId,mutation),
  ]);
  return updated.meta?.changes === 1 ? {ok:true,revision:revision+1,status:submit?'submitted':'draft'} : {error:'conflict'};
}

// This function must only be used by the server-side recruiter notification path.
export async function readPersonalityResultForNotification(env, attemptId) {
  const row=await env.ASSESSMENT_DB.prepare("SELECT result_encrypted FROM workplace_personality_attempts WHERE attempt_id=? AND status='submitted'").bind(attemptId).first();
  return row ? unpack(env,row.result_encrypted) : null;
}

// The candidate's own draft, for resuming in the same session. Never includes the result.
export async function readPersonalityDraft(env, attemptId, candidateId) {
  const row=await env.ASSESSMENT_DB.prepare('SELECT status,revision,answers_encrypted FROM workplace_personality_attempts WHERE attempt_id=? AND candidate_id=?').bind(attemptId,candidateId).first();
  if (!row) return null;
  return {status:row.status, revision:row.revision, answers: row.answers_encrypted ? await unpack(env,row.answers_encrypted) : {}};
}

// When an attempt closes on its deadline, saved answers are submitted as they stand (blanks allowed),
// the same way an AP/AR attempt is graded on time-out. A closed draft with no answers stays a draft
// and is never emailed.
export async function finalizeClosedPersonalityDrafts(env, limit = 20) {
  const db=env.ASSESSMENT_DB;
  const rows=await db.prepare("SELECT w.attempt_id,w.revision,w.answers_encrypted,w.form_version,v.question_payload_json,v.scoring_key_json FROM workplace_personality_attempts w JOIN attempts a ON a.id=w.attempt_id JOIN assessment_versions v ON v.id=a.version_id WHERE w.status='draft' AND w.answers_encrypted IS NOT NULL AND w.notify_status NOT IN ('closed_empty','closed_unreadable') AND a.status IN ('completed','timed_out') LIMIT ?").bind(limit).all();
  for (const row of rows.results || []) {
    let answers;
    // Rows that can never be submitted are marked, so they do not fill every later batch and starve
    // answered attempts behind them.
    const skip = status => db.prepare("UPDATE workplace_personality_attempts SET notify_status=? WHERE attempt_id=? AND status='draft'").bind(status,row.attempt_id).run();
    let spec;
    try { spec=personalitySpec(JSON.parse(row.question_payload_json||'{}'), JSON.parse(row.scoring_key_json||'{}')); } catch { await skip('closed_unreadable'); continue; }
    // A stored row must be scored by its own form, never by a different version's keys.
    if (spec.formVersion !== row.form_version) { await skip('closed_unreadable'); continue; }
    try { answers=normalizePersonalityAnswers(await unpack(env,row.answers_encrypted), spec); } catch { await skip('closed_unreadable'); continue; }
    if (!Object.values(answers).some(value => value !== null)) { await skip('closed_empty'); continue; }
    const at=iso();
    await db.prepare("UPDATE workplace_personality_attempts SET result_encrypted=?,status='submitted',revision=revision+1,updated_at=?,submitted_at=? WHERE attempt_id=? AND status='draft' AND revision=?")
      .bind(await pack(env, scorePersonality(answers, spec)), at, at, row.attempt_id, row.revision).run();
  }
}
