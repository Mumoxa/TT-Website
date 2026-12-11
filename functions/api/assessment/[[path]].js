/**
 * Talent Tree candidate AP assessment + private admin API.
 * Cloudflare Pages Function: /api/assessment/*
 *
 * Intentional isolation: ASSESSMENT_DB is a separate D1 binding; existing
 * offer DB / PDF_BUCKET and offer routes are never modified here.
 *
 * IMPORTANT: Answer keys exist only inside PRIVATE D1 assessment_versions.
 * The public GitHub repository must not contain real candidate test keys.
 */
import {normalizeScreening, ScreeningValidationError} from '../../../src/assessments/screening.js';
import {identityHash,encryptId,maskId,publicScreening,PrivacyConfigurationError,decryptPrivate} from '../../lib/candidate-privacy.js';
import { buildOverview } from '../../lib/candidate-overview.js';
import {assertPracticeIsolation,assertPrepIsolation} from '../../lib/practice-isolation.js';
import {prepForSlug} from '../../../src/assessments/prep/index.js';
import {practiceForSlug} from '../../../src/assessments/practice-tables.js';
import {candidateResult} from '../../lib/candidate-results.js';
import { assessmentCatalog } from '../../lib/assessment-catalog.js';
import {PERSONALITY_SLUG, personalitySpec, formVersionOf} from '../../lib/hpi-personality.js';
import {isPersonalityPayload,isPersonalitySlug,personalityOpen,publicPersonalityAssessment,personalityDraftView,personalityReportData,notifyPendingPersonality,PERSONALITY_SECONDS,PERSONALITY_MAX_ATTEMPTS,PERSONALITY_ATTEMPT_MESSAGE,PERSONALITY_NOTICE_VERSION,PERSONALITY_FORMAT} from '../../lib/workplace-personality-flow.js';
import {createPersonalityAttempt,writePersonalityAttempt} from '../../lib/workplace-personality-store.js';
import { assessmentAdmin, assessmentLogin } from '../../lib/assessment-admin.js';
import {
  AssessmentInputError, apiJson, assessmentContentNeedsBrandReview, failure, requestJson, sameOrigin, normalizeIdentity, newToken, tokenHash,
  isToken, id, nowIso, cookieHeader, getCookie, publicAssessment,
  cleanSubmission, cleanWorkbook, scoreAssessment, validateAssessmentPackage,
} from '../../lib/assessment-core.js';
import { calculateCell } from '../../../src/assessments/formulas.js';
import { scenarioWorkingCells } from '../../../src/assessments/workbook.js';
import { newAttemptTimes } from '../../lib/assessment-core.js';
import { DEFAULT_ASSESSMENT_SECONDS } from '../../lib/assessment-deadlines.js';
import { notifyPendingResults } from '../../lib/assessment-email.js';
import { BATTERY_FORMAT, BatteryError, batteryWorkbookRules, cleanBatteryWorkbook, gradeBattery, isBatteryPayload } from '../../lib/battery.js';
import { combineScores } from '../../lib/assessment-review.js';
import { speedAccuracy } from '../../lib/speed-accuracy.js';
import { integrityOn, INTEGRITY_STATEMENT_VERSION, INTEGRITY_EVENTS, LONG_LEAVE_MS, integritySummary } from '../../../src/assessments/integrity.js';
import { compareForms } from '../../lib/form-comparison.js';
import { buildComparison, ComparisonError, DEFAULT_LIMIT, compareAttempts, poolAttempts, fullName } from '../../lib/comparative-report.js';
import { activeForms, takenFormLabels, chooseForm, secureRandom, formShape, formLabelOf, FORM_LABELS } from '../../lib/assessment-forms.js';

const HEADER = 'x-tt-assessment-admin';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_KEYS = 'a.id, a.invitation_id, a.candidate_id, a.definition_id, a.version_id, a.status, a.started_at_ms, a.expires_at_ms, a.closed_at_ms, a.save_revision, a.last_saved_at_ms, a.mcq_answers_json, a.structured_answers_json, a.workbook_json';
const safeParse = (str, fallback) => { try { return JSON.parse(str); } catch { return fallback; } };
const resultRows = (result) => result?.results || [];

function route(request) {
  return new URL(request.url).pathname.replace(/^\/api\/assessment\/?/, '').split('/').filter(Boolean);
}

function requireDatabase(env) {
  return env.ASSESSMENT_DB ? null : failure('The assessment service is not configured.', 503);
}

function blockPublicSearchIndex() {
  return { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store, private' };
}

async function audit(db, actorType, actorId, attemptId, eventType) {
  // Deliberately no raw invitation token, PII or workbook data in audit metadata.
  try {
    await db.prepare('INSERT INTO audit_events (id, actor_type, actor_id, attempt_id, event_type, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id(), actorType, actorId || null, attemptId || null, eventType, nowIso()).run();
  } catch { /* audit failures should not destroy a completed assessment */ }
}

// Retry throttling for the start route is switched off while the assessment is being tested,
// so a candidate can retry the same ID repeatedly. Set to true to restore the per-source limit
// of 30 starts per minute. Invitation probing and admin sign-in stay limited either way.
export const START_THROTTLE_ENABLED = false;

// Persistent per-source throttling across isolates. No raw IP or token is retained.
async function publicRateLimit(request, db, operation) {
  const source = request.headers.get('CF-Connecting-IP') || 'local';
  const actor = await tokenHash(operation + ':' + source);
  const cutoff = new Date(Date.now()-60000).toISOString();
  const event = 'assessment.rate.' + operation;
  const at = nowIso();
  const changed = await db.prepare(
    'INSERT INTO audit_events (id,actor_type,actor_id,event_type,created_at) ' +
    'SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM audit_events WHERE actor_id=? AND event_type=? AND created_at>?) < 30'
  ).bind(id(),'system',actor,event,at,actor,event,cutoff).run();
  return changed?.meta?.changes ? null : apiJson({ok:false,message:'Too many requests. Try again in a minute.'},429,{'Retry-After':'60'});
}

export function errorResponse(error) {
  if(error instanceof ScreeningValidationError)return failure(error.message,400);
  if(error instanceof PrivacyConfigurationError)return failure('Private candidate registration is not configured. Please try again later.',503);
  // Two simultaneous starts with the same ID number: the ordinal key rejects the second.
  if (/UNIQUE constraint failed: assessment_identity_attempts/.test(String(error?.message || ''))) return failure('A start for this ID number was just recorded. Refresh the page and check your results before trying again.', 409);
  if (/UNIQUE constraint failed|FOREIGN KEY constraint failed/.test(String(error?.message || ''))) return failure('This invitation is already in use.', 409);
  if (error?.message === 'Request too large.') return failure(error.message,413);
  if (error instanceof AssessmentInputError || error instanceof BatteryError) return failure(error.message,400);
  if (error instanceof SyntaxError || error?.message?.startsWith('Invalid') ||
    error?.message?.startsWith('Please') || error?.message?.startsWith('Assessment') ||
    error?.message?.startsWith('Question') || error?.message?.startsWith('Too many') ||
    error?.message?.startsWith('Cell') || error?.message?.startsWith('Workbook')) return failure(error.message, 400);
  console.error('assessment_api_error', String(error?.name || 'Error')); // do not log raw candidate data
  return failure('The assessment service could not complete this request.', 500);
}

async function candidateAttempt(request, db) {
  const sessionToken = getCookie(request);
  if (!sessionToken) return null;
  const hash = await tokenHash(sessionToken);
  return db.prepare(
    'SELECT ' + PUBLIC_KEYS + ', c.first_name, c.surname, c.email, COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id),1) AS attempt_number, d.slug, d.title, d.client_name, d.duration_seconds, v.question_payload_json, v.scoring_key_json, v.scoring_engine_version ' +
    'FROM attempts a JOIN candidates c ON c.id=a.candidate_id ' +
    'JOIN assessment_definitions d ON d.id=a.definition_id ' +
    'JOIN assessment_versions v ON v.id=a.version_id ' +
    'WHERE a.session_token_sha256=?'
  ).bind(hash).first();
}

function attemptView(a, personality = null) {
  const version = { question_payload_json: a.question_payload_json };
  const isPersonality = isPersonalityPayload(safeParse(a.question_payload_json, {}));
  return {
    attempt_id: a.id, status: a.status, attempt_number:a.attempt_number||1,
    first_name: a.first_name, surname: a.surname,
    client_name: safeParse(a.question_payload_json,{})._metadata?.client_name || a.client_name, title: safeParse(a.question_payload_json,{})._metadata?.title || a.title,
    started_at_ms: a.started_at_ms, expires_at_ms: a.expires_at_ms,
    save_revision: a.save_revision, last_saved_at_ms: a.last_saved_at_ms,
    server_now_ms: Date.now(),
    // Copy blocking and page-leave recording are on for this assessment (see src/assessments/integrity.js).
    ...(integrityOn(a.slug) && !isPersonality ? { integrity_checks: true } : {}),
    responses: {
      mcq: safeParse(a.mcq_answers_json, {}),
      structured: safeParse(a.structured_answers_json, {}),
      workbook: safeParse(a.workbook_json, {}),
    },
    assessment: isPersonality ? publicPersonalityAssessment(safeParse(a.question_payload_json, {}), safeParse(a.scoring_key_json, {})) : publicAssessment(version),
    ...(isPersonality ? { personality: personality || { status: 'draft', revision: 0, answers: {} } } : {}),
  };
}

async function gradeAndStore(db, attemptId) {
  const a = await db.prepare(
    'SELECT a.id, a.mcq_answers_json, a.structured_answers_json, a.workbook_json, v.question_payload_json, v.scoring_key_json, v.scoring_engine_version ' +
    'FROM attempts a JOIN assessment_versions v ON v.id=a.version_id WHERE a.id=? AND a.status IN (\'completed\', \'timed_out\')'
  ).bind(attemptId).first();
  if (!a) return;
  // The personality profile has no occupational score; its result lives in workplace_personality_attempts.
  if (isPersonalityPayload(safeParse(a.question_payload_json, {}))) return;
  const questions = publicAssessment({ question_payload_json: a.question_payload_json });
  const rubric = safeParse(a.scoring_key_json, {});
  const answers = { mcq: safeParse(a.mcq_answers_json, {}), structured: safeParse(a.structured_answers_json, {}) };
  const payloadObj = safeParse(a.question_payload_json, {});
  const score = isBatteryPayload(payloadObj)
    ? gradeBattery({ payload: payloadObj, key: rubric }, { ...answers, workbook: safeParse(a.workbook_json, {}) })
    : scoreAssessment(questions, rubric, answers);
  await db.prepare(
    'INSERT INTO results (id, attempt_id, scoring_version, overall_score, knowledge_score, reconciliation_score, breakdown_json, critical_flags_json, interpretation, graded_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(attempt_id) DO NOTHING'
  ).bind(id(), attemptId, a.scoring_engine_version, score.overall_score, score.knowledge_score,
    score.reconciliation_score, JSON.stringify(score.breakdown), JSON.stringify(score.critical_flags),
    score.interpretation, nowIso()).run();
}

async function closeAttempt(db, a, now, requestedStatus) {
  if (!a) return 'not_found';
  if (a.status !== 'active') { await gradeAndStore(db, a.id); return a.status; }
  const expired = now >= Number(a.expires_at_ms);
  if (!expired && requestedStatus !== 'completed') return 'active';
  const status = expired ? 'timed_out' : 'completed';
  const clause = status === 'completed' ? 'AND expires_at_ms > ?' : 'AND expires_at_ms <= ?';
  const changed = await db.prepare(
    'UPDATE attempts SET status=?, closed_at_ms=?, updated_at=? WHERE id=? AND status=? ' + clause
  ).bind(status, now, nowIso(), a.id, 'active', now).run();
  if (changed?.meta?.changes) {
    await gradeAndStore(db, a.id);
    await audit(db, 'system', null, a.id, status === 'timed_out' ? 'assessment.timed_out' : 'assessment.submitted');
  }
  const refreshed = await db.prepare('SELECT status FROM attempts WHERE id=?').bind(a.id).first();
  // Best effort to repair a result missing after a previous failure.
  if (refreshed?.status !== 'active') await gradeAndStore(db, a.id);
  return refreshed?.status || status;
}

async function saveProgress(db, a, data, submit = false) {
  if(data.attempt_id!==a.id)return apiJson({ok:false,session_changed:true,message:"This tab belongs to another assessment session. Reopen the correct invitation."},409);
  const publicQuestions = publicAssessment({ question_payload_json: a.question_payload_json });
  const submission = cleanSubmission(data, publicQuestions);
  const isBattery = publicQuestions.format === BATTERY_FORMAT;
  const workbook = isBattery
    ? cleanBatteryWorkbook(data.workbook || {}, batteryWorkbookRules(publicQuestions))
    : cleanWorkbook(data.workbook || {});
  const expectedRevision = Number(data.save_revision);
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) return failure('Missing or invalid save revision.', 400);
  const now = Date.now();
  const changed = await db.prepare(
    'UPDATE attempts SET mcq_answers_json=?, structured_answers_json=?, workbook_json=?, ' +
    'save_revision=save_revision+1, last_saved_at_ms=?, updated_at=?, status=?, closed_at_ms=? ' +
    "WHERE id=? AND status=? AND expires_at_ms > (strftime('%s','now')*1000 + CAST(substr(strftime('%f','now'),4,3) AS INTEGER)) AND save_revision=?"
  ).bind(JSON.stringify(submission.mcq), JSON.stringify(submission.structured), JSON.stringify(workbook),
    now, nowIso(), submit ? 'completed' : 'active', submit ? now : null, a.id, 'active', expectedRevision).run();

  if (!changed?.meta?.changes) {
    const status = await closeAttempt(db, a, Date.now(), null);
    if (status !== 'active') return submit ? apiJson({ok:true,status,server_now_ms:Date.now()}) : failure('Your assessment has closed. Your last saved work was retained.', 409);
    return apiJson({ ok: false, conflict: true, message: 'Another save was completed. Reload your saved answers before continuing.' }, 409);
  }
  // Persist an audit snapshot of each successfully saved workbook revision.
  // The attempts row remains the authoritative last saved state if this
  // supplementary snapshot write ever fails.
  try {
    await db.prepare('INSERT INTO workbook_snapshots (id, attempt_id, revision, workbook_json, saved_at_ms) VALUES (?, ?, ?, ?, ?)')
      .bind(id(), a.id, expectedRevision + 1, JSON.stringify(workbook), now).run();
  } catch { /* last saved workbook remains in attempts.workbook_json */ }
  if (submit) {
    await gradeAndStore(db, a.id);
    await audit(db, 'candidate', a.candidate_id, a.id, 'assessment.submitted');
  }
  return apiJson({ ok: true, ...(submit ? {status:'completed'} : {}), save_revision: expectedRevision + 1, saved_at_ms: now, server_now_ms: Date.now() });
}

// Owner decision 2026-11-27 (was 3 from 2026-11-05): each person (by South African ID number) may start an
// assessment at most 2 times, and the second attempt is final. Every start counts, whether it was submitted, timed
// out or left unfinished. Repeat attempts on the same questions raised scores by memory, so a person is also never
// given the same parallel form twice (see functions/lib/assessment-forms.js).
export const MAX_ATTEMPTS_PER_ID = 2;
const ATTEMPT_LIMIT_MESSAGE = 'You have used both attempts for this assessment. Your second attempt is final. If you think this is a mistake, email hello@talenttree.co.za.';
const FORMS_EXHAUSTED_MESSAGE = 'You have already taken every version of this assessment. If you think this is a mistake, email hello@talenttree.co.za.';

async function startAttempt(request, db, env) {
  const data=await requestJson(request);
  const identity=normalizeIdentity(data);
  const open=typeof data.assessment_slug==='string' && /^[a-z0-9-]{3,60}$/.test(data.assessment_slug);
  let invited;
  if(open){
    const definition=await db.prepare("SELECT id AS definition_id,slug,client_name,title,status AS assessment_status,duration_seconds,current_version_id FROM assessment_definitions WHERE slug=? AND status='published' AND current_version_id IS NOT NULL").bind(data.assessment_slug).first();
    if(!definition)return failure('This assessment is not open right now.',404);
    invited={...definition,id:id()};
  }else{
    if(!isToken(data.invitation_token))return failure('Choose an assessment link to begin.',400);
    invited=await db.prepare('SELECT i.*,d.slug,d.client_name,d.title,d.status AS assessment_status,d.duration_seconds,d.current_version_id FROM invitations i JOIN assessment_definitions d ON d.id=i.definition_id WHERE i.token_sha256=?').bind(await tokenHash(data.invitation_token)).first();
    if(!invited||invited.status!=='issued'||Date.parse(invited.expires_at)<=Date.now()||invited.assessment_status!=='published'||!invited.current_version_id)return failure('This invitation is unavailable or has expired. Contact your recruiter.',403);
    if(invited.intended_email&&invited.intended_email.toLowerCase()!==identity.email)return failure('Please use the email address associated with your invitation.',403);
  }
  // The personality profile asks only for contact and ID details; the other assessments also ask about availability and travel.
  const screening=normalizeScreening(data,new Date(),{availability:!isPersonalitySlug(invited.slug)});
  // Parallel forms: draw at random from the active forms this person has not taken for this assessment.
  // Without forms the assessment's current version is used, as before.
  const hash=await identityHash(env,invited.definition_id,screening.id_number);
  const forms=await activeForms(db,invited.definition_id);
  const pick=chooseForm(forms,forms.length?await takenFormLabels(db,invited.definition_id,hash):[],secureRandom);
  if(pick.exhausted)return failure(FORMS_EXHAUSTED_MESSAGE,403);
  const versionId=pick.form?pick.form.version_id:invited.current_version_id;
  const version=await db.prepare('SELECT question_payload_json,scoring_key_json FROM assessment_versions WHERE id=?').bind(versionId).first();
  const payload=safeParse(version?.question_payload_json,{});
  // HR lacks its candidate runner and review flow. Do not start a timed attempt
  // even if an HR version was inserted or published outside this API.
  if(payload.format==='hr-generalist-v1')return failure('This assessment is not open right now.',404);
  // The personality profile opens only behind ENABLE_HPI_PERSONALITY, and only on its own definition.
  const personality=isPersonalitySlug(invited.slug)||isPersonalityPayload(payload);
  if(personality&&(!personalityOpen(env)||!isPersonalitySlug(invited.slug)||!isPersonalityPayload(payload)))return failure('This assessment is not open right now.',404);
  if(personality&&data.personality_notice_version!==PERSONALITY_NOTICE_VERSION)return failure('Please read and accept the questionnaire notice before starting.',400);
  // The reasoning questions and keys come from the private version; refuse to start if they do not match.
  if(personality){try{personalitySpec(payload,safeParse(version?.scoring_key_json,{}));}catch{return failure('This assessment needs a content review before it can start.',503);}}
  if(!personality){
  // Practice is checked against this assessment's own family (slug-scoped), never another's.
  if(isBatteryPayload(payload)){try{assertPracticeIsolation(payload,safeParse(version.scoring_key_json,{}),practiceForSlug(invited.slug));}catch{return failure('This assessment needs a practice-content review before it can start.',503);}}
  // Check the public projection before creating a timed attempt; never alias opaque IDs.
  if(assessmentContentNeedsBrandReview({assessment:publicAssessment(version)}))return failure('Assessment content needs a branding review. Please contact Talent Tree.',503);
  }
  const integrity=!personality&&integrityOn(invited.slug);
  if(integrity&&data.integrity_statement_version!==INTEGRITY_STATEMENT_VERSION)return failure('Please confirm the honesty statement before starting.',400);
  const maxAttempts=personality?PERSONALITY_MAX_ATTEMPTS:MAX_ATTEMPTS_PER_ID;
  const limitMessage=personality?PERSONALITY_ATTEMPT_MESSAGE:ATTEMPT_LIMIT_MESSAGE;
  const used=await db.prepare('SELECT COUNT(*) AS n FROM assessment_identity_attempts WHERE definition_id=? AND id_hash=?').bind(invited.definition_id,hash).first();
  if(Number(used?.n||0)>=maxAttempts)return failure(limitMessage,403);
  const ciphertext=await encryptId(env,screening.id_number);
  const start=newAttemptTimes(Date.now(),personality?PERSONALITY_SECONDS:DEFAULT_ASSESSMENT_SECONDS);
  const candidateId=id(),attemptId=id(),sessionToken=newToken(),sessionHash=await tokenHash(sessionToken),at=nowIso();
  const operations=[];
  if(open)operations.push(db.prepare("INSERT INTO invitations (id,definition_id,token_sha256,status,issued_at,expires_at,redeemed_at,created_at) VALUES (?,?,?,'redeemed',?,?,?,?)").bind(invited.id,invited.definition_id,await tokenHash(newToken()),at,new Date(start.expires_at_ms).toISOString(),at,at));
  const columns='id,first_name,surname,email,privacy_notice_version,consent_recorded_at,created_at,contact_number,id_number_encrypted,id_number_masked,earliest_start_date,first_day_confirmed,travel_mode,travel_description,own_transport,assignment_available,assignment_note';
  const values=[candidateId,identity.first_name,identity.surname,identity.email,personality?PERSONALITY_NOTICE_VERSION:'open-assessment-retained-results-v3',at,at,screening.contact_number,ciphertext,maskId(screening.id_number),screening.earliest_start_date,screening.first_day_confirmed===null?null:1,screening.travel_mode,screening.travel_description,screening.own_transport,screening.assignment_available,screening.assignment_note];
  // The chosen version must still be live when the write commits: the current version, or an active form.
  const live="(d.current_version_id=? OR EXISTS (SELECT 1 FROM assessment_forms f WHERE f.definition_id=d.id AND f.version_id=? AND f.active=1))";
  const condition=open?"EXISTS (SELECT d.id FROM assessment_definitions d WHERE d.id=? AND d.status='published' AND "+live+")":"EXISTS (SELECT i.id FROM invitations i JOIN assessment_definitions d ON d.id=i.definition_id WHERE i.id=? AND i.status='issued' AND i.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND d.status='published' AND "+live+")";
  operations.push(db.prepare('INSERT INTO candidates ('+columns+') SELECT '+values.map(()=>'?').join(',')+' WHERE '+condition).bind(...values,open?invited.definition_id:invited.id,versionId,versionId));
  // Allocate the next ordinal atomically with the new candidate and attempt graph.
  // The limit is enforced again inside the write, so two simultaneous starts cannot both pass the check above.
  operations.push(db.prepare('INSERT INTO assessment_identity_attempts (definition_id,id_hash,candidate_id,created_at_ms,attempt_number) SELECT ?,?,?,?,COALESCE(MAX(attempt_number),0)+1 FROM assessment_identity_attempts WHERE definition_id=? AND id_hash=? HAVING COUNT(*)<?').bind(invited.definition_id,hash,candidateId,start.started_at_ms,invited.definition_id,hash,maxAttempts));
  operations.push(db.prepare('INSERT INTO attempts (id,invitation_id,candidate_id,definition_id,version_id,session_token_sha256,status,started_at_ms,expires_at_ms,created_at,updated_at,integrity_statement_version) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM assessment_identity_attempts WHERE candidate_id=?)').bind(attemptId,invited.id,candidateId,invited.definition_id,versionId,sessionHash,'active',start.started_at_ms,start.expires_at_ms,at,at,integrity?INTEGRITY_STATEMENT_VERSION:null,candidateId));
  if(!open)operations.push(db.prepare("UPDATE invitations SET status='redeemed',redeemed_at=? WHERE id=? AND status='issued'").bind(at,invited.id));
  await db.batch(operations);
  const a=await db.prepare('SELECT '+PUBLIC_KEYS+',c.first_name,c.surname,COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id),1) AS attempt_number,d.slug,d.title,d.client_name,v.question_payload_json,v.scoring_key_json FROM attempts a JOIN candidates c ON c.id=a.candidate_id JOIN assessment_definitions d ON d.id=a.definition_id JOIN assessment_versions v ON v.id=a.version_id WHERE a.id=?').bind(attemptId).first();
  if(!a)return failure(limitMessage,403);
  await audit(db,'candidate',candidateId,attemptId,'assessment.started');
  if(personality){
    const created=await createPersonalityAttempt(env,{attemptId,candidateId,identityHash:hash,noticeVersion:PERSONALITY_NOTICE_VERSION,formVersion:formVersionOf(payload)});
    if(!created.ok){
      await db.prepare("UPDATE attempts SET status='void',closed_at_ms=?,updated_at=? WHERE id=?").bind(Date.now(),nowIso(),attemptId).run();
      return failure(PERSONALITY_ATTEMPT_MESSAGE,403);
    }
    return apiJson({ok:true,...attemptView(a,{status:'draft',revision:0,answers:{}})},200,{'Set-Cookie':cookieHeader(request,sessionToken)});
  }
  return apiJson({ok:true,...attemptView(a)},200,{'Set-Cookie':cookieHeader(request,sessionToken)});
}

async function completionResponse(db,attemptId,status) {
  const row=await db.prepare('SELECT a.id,a.started_at_ms,a.expires_at_ms,c.first_name,c.surname,COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id),1) AS attempt_number,d.client_name,d.title,v.question_payload_json,r.overall_score,r.knowledge_score,r.reconciliation_score,r.breakdown_json FROM attempts a JOIN candidates c ON c.id=a.candidate_id JOIN assessment_definitions d ON d.id=a.definition_id JOIN assessment_versions v ON v.id=a.version_id LEFT JOIN results r ON r.attempt_id=a.id WHERE a.id=?').bind(attemptId).first();
  return apiJson({ok:true,attempt_id:attemptId,status,attempt_number:row?.attempt_number||1,first_name:row?.first_name||'',surname:row?.surname||'',client_name:row?.client_name||'Talent Tree',title:row?.title||'Assessment',started_at_ms:row?.started_at_ms,expires_at_ms:row?.expires_at_ms,server_now_ms:Date.now(),...(isPersonalityPayload(safeParse(row?.question_payload_json,{}))?{format:PERSONALITY_FORMAT,candidate_result:null}:{candidate_result:candidateResult(row)})});
}

async function inviteMeta(request, db) {
  const token = new URL(request.url).searchParams.get('token');
  if (!isToken(token)) return failure('A valid invitation is required.', 400);
  const i = await db.prepare(
    'SELECT i.status, i.expires_at, d.slug, d.title, d.client_name, d.duration_seconds, v.question_payload_json ' +
    'FROM invitations i JOIN assessment_definitions d ON d.id=i.definition_id ' +
    'LEFT JOIN assessment_versions v ON v.id=d.current_version_id WHERE i.token_sha256=?'
  ).bind(await tokenHash(token)).first();
  if (!i || i.status !== 'issued' || Date.parse(i.expires_at) <= Date.now() || safeParse(i.question_payload_json,{}).format === 'hr-generalist-v1') return failure('Invitation unavailable.', 404);
  // Only the candidate-facing instruction text, shown before the timer starts. Never questions or keys.
  let instructions;
  try { const payload = JSON.parse(i.question_payload_json || '{}'); if (payload.format === 'battery-v2' && typeof payload.instructions === 'string') instructions = payload.instructions.trim().slice(0, 1500) || undefined; } catch { instructions = undefined; }
  // Invited candidates need to know they are taking the personality profile, so they see its notice and send its version.
  const payload = safeParse(i.question_payload_json, {}), personality = isPersonalityPayload(payload);
  // For the personality profile, advertise the enforced limit and the real question count (counts only, never items).
  return apiJson({ ok: true, title: i.title, client_name: i.client_name, duration_seconds: personality ? PERSONALITY_SECONDS : i.duration_seconds,
    ...(personality ? { kind: 'personality', item_count: 50 + (Array.isArray(payload.reasoning) ? payload.reasoning.length : 0) } : {}), ...(instructions ? { instructions } : {}),
    ...(!personality && integrityOn(i.slug) ? { integrity_checks: true } : {}) });
}

async function requireAdmin(request, env) {
  const verification = await assessmentAdmin(request, env);
  if (!verification) return failure('Admin sign-in required.', 401);
  return null;
}

async function adminDraft(request, db) {
  const data = await requestJson(request);
  const pkg = validateAssessmentPackage(data);
  const slug = typeof data.slug === 'string' ? data.slug.trim() : '';
  const name = typeof data.client_name === 'string' ? data.client_name.trim() : '';
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if (!/^[a-z0-9-]{3,60}$/.test(slug) || name.length < 2 || name.length > 120 || title.length < 8 || title.length > 160) {
    return failure('Invalid client, slug or assessment title.', 400);
  }
  const old = await db.prepare('SELECT id, status FROM assessment_definitions WHERE slug=?').bind(slug).first();
  const definitionId = old?.id || id();
  const versionId = id();
  const at = nowIso();
  const previous = old ? await db.prepare('SELECT count(*) AS n FROM assessment_versions WHERE definition_id=?').bind(definitionId).first() : null;
  const versionLabel = 'v' + (Number(previous?.n || 0) + 1);
  const duration = DEFAULT_ASSESSMENT_SECONDS;
  const operations = [];
  if (!old) {
    operations.push(db.prepare(
      'INSERT INTO assessment_definitions (id, slug, client_name, title, duration_seconds, current_version_id, status, created_at, updated_at) ' +
      'VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)'
    ).bind(definitionId, slug, name, title, duration, 'draft', at, at));
  }
  operations.push(db.prepare(
    'INSERT INTO assessment_versions (id, definition_id, version_label, question_payload_json, scoring_key_json, scoring_engine_version, published_at, created_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(versionId, definitionId, versionLabel, JSON.stringify({...pkg.question_payload,_metadata:{title,client_name:name}}),
    JSON.stringify(pkg.scoring_key), pkg.engine || 'ap-deterministic-v1', null, at));
  await db.batch(operations);
  await audit(db, 'admin', null, null, 'assessment.draft_saved');
  return apiJson({ ok: true, assessment_id: definitionId, version_id: versionId, version_label: versionLabel });
}

async function adminReadDraft(db,versionId) {
  const row=await db.prepare('SELECT v.*,d.slug,d.title,d.client_name FROM assessment_versions v JOIN assessment_definitions d ON d.id=v.definition_id WHERE v.id=?').bind(versionId).first();
  if(!row)return failure('Assessment version not found.',404);
  const questionPayload=JSON.parse(row.question_payload_json);
  const metadata=questionPayload._metadata || {};delete questionPayload._metadata;
  return apiJson({ok:true,version_id:row.id,published:!!row.published_at,package:{slug:row.slug,title:metadata.title||row.title,client_name:metadata.client_name||row.client_name,question_payload:questionPayload,scoring_key:JSON.parse(row.scoring_key_json)}});
}
async function adminPublish(request,db) {
  const data=await requestJson(request);
  if(data.content_approved!==true || data.privacy_approved!==true || typeof data.approval_reference!=='string' || data.approval_reference.trim().length<8 || data.approval_reference.length>200) {
    return failure('Assessment content and privacy approvals with a reference are required.',400);
  }
  const version=await db.prepare('SELECT v.*, d.slug FROM assessment_versions v JOIN assessment_definitions d ON d.id=v.definition_id WHERE v.id=?').bind(typeof data.version_id==='string'?data.version_id:'').first();
  if(!version)return failure('Assessment draft not found.',404);
  // The personality profile's statements are fixed in code; publishing it only needs the same approvals.
  const personalityDraft=isPersonalityPayload(safeParse(version.question_payload_json,{}));
  if(personalityDraft&&!isPersonalitySlug(version.slug))return failure('This draft cannot be published.',400);
  if(!personalityDraft){
  validateAssessmentPackage({question_payload:JSON.parse(version.question_payload_json),scoring_key:JSON.parse(version.scoring_key_json)});
  if(assessmentContentNeedsBrandReview({assessment:publicAssessment(version)}))return failure('Assessment identifiers or workbook sources need a branding review before publishing.',400);
  if(isBatteryPayload(JSON.parse(version.question_payload_json))){try{assertPracticeIsolation(JSON.parse(version.question_payload_json),JSON.parse(version.scoring_key_json),practiceForSlug(version.slug));}catch{return failure('Practice content overlaps this assessment. Review practice before publishing.',400);}}
  // Preparation content is checked at publish too, so a content change cannot silently collide with it.
  // The start route never runs this check: prep can hide itself but never stop a candidate starting.
  if(isBatteryPayload(JSON.parse(version.question_payload_json))){try{assertPrepIsolation(JSON.parse(version.question_payload_json),JSON.parse(version.scoring_key_json),prepForSlug(version.slug));}catch{return failure('Preparation content overlaps this assessment. Review preparation before publishing.',400);}}
  }
  const at=nowIso();
  const metadata=JSON.parse(version.question_payload_json)._metadata||{};
  // Parallel forms: publishing with form_label adds this version as form A, B, C... of the assessment. It must share
  // the blueprint of the forms already live; a new version of an existing label replaces that form and keeps its
  // label, so anyone who took the old version is never given its correction.
  if(data.form_label!==undefined){
    if(personalityDraft||!FORM_LABELS.includes(data.form_label))return failure('Form label must be one of '+FORM_LABELS.join(', ')+'.',400);
    const live=await db.prepare("SELECT v.question_payload_json FROM assessment_forms f JOIN assessment_versions v ON v.id=f.version_id WHERE f.definition_id=? AND f.active=1 AND f.form_label<>? LIMIT 1").bind(version.definition_id,data.form_label).first()
      || await db.prepare('SELECT v.question_payload_json FROM assessment_definitions d JOIN assessment_versions v ON v.id=d.current_version_id WHERE d.id=? AND d.current_version_id<>?').bind(version.definition_id,version.id).first();
    if(live&&formShape(safeParse(live.question_payload_json,{}))!==formShape(JSON.parse(version.question_payload_json)))return failure('This version does not match the blueprint of the live forms (sections, activity types, points and option counts). Parallel forms must share it.',400);
    const hasCurrent=await db.prepare("SELECT current_version_id FROM assessment_definitions WHERE id=? AND current_version_id IS NOT NULL AND status='published'").bind(version.definition_id).first();
    await db.batch([
      db.prepare('UPDATE assessment_versions SET published_at=COALESCE(published_at,?) WHERE id=?').bind(at,version.id),
      db.prepare('UPDATE assessment_forms SET active=0 WHERE definition_id=? AND form_label=? AND active=1').bind(version.definition_id,data.form_label),
      db.prepare('INSERT INTO assessment_forms (definition_id,version_id,form_label,active,created_at) VALUES (?,?,?,1,?) ON CONFLICT(definition_id,version_id) DO UPDATE SET form_label=excluded.form_label,active=1').bind(version.definition_id,version.id,data.form_label,at),
      // Form A (or the first form of an unpublished assessment) is the catalogue's reference version.
      ...(data.form_label==='A'||!hasCurrent?[db.prepare('UPDATE assessment_definitions SET current_version_id=?,status=?,duration_seconds=?,updated_at=?,title=COALESCE(?,title),client_name=COALESCE(?,client_name) WHERE id=?').bind(version.id,'published',DEFAULT_ASSESSMENT_SECONDS,at,metadata.title||null,metadata.client_name||null,version.definition_id)]:[]),
      db.prepare('INSERT INTO audit_events (id,actor_type,actor_id,event_type,safe_metadata_json,created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id(),'admin',version.id,'assessment.published',JSON.stringify({approval_reference:data.approval_reference.trim(),content_approved:true,privacy_approved:true,form_label:data.form_label}),at),
    ]);
    return apiJson({ok:true,assessment_id:version.definition_id,version_id:version.id,version_label:version.version_label,form_label:data.form_label});
  }
  await db.batch([
    db.prepare('UPDATE assessment_versions SET published_at=COALESCE(published_at,?) WHERE id=?').bind(at,version.id),
    db.prepare('UPDATE assessment_definitions SET current_version_id=?,status=?,duration_seconds=?,updated_at=?,title=COALESCE(?,title),client_name=COALESCE(?,client_name) WHERE id=?').bind(version.id,'published',personalityDraft?PERSONALITY_SECONDS:DEFAULT_ASSESSMENT_SECONDS,at,metadata.title||null,metadata.client_name||null,version.definition_id),
    db.prepare('INSERT INTO audit_events (id,actor_type,actor_id,event_type,safe_metadata_json,created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id(),'admin',version.id,'assessment.published',JSON.stringify({approval_reference:data.approval_reference.trim(),content_approved:true,privacy_approved:true}),at),
  ]);
  return apiJson({ok:true,assessment_id:version.definition_id,version_id:version.id,version_label:version.version_label});
}

async function adminInvite(request, db) {
  const data = await requestJson(request);
  const assessmentId = typeof data.assessment_id === 'string' ? data.assessment_id : '';
  const email = typeof data.intended_email === 'string' ? data.intended_email.trim().toLowerCase() : '';
  const validDays = Number(data.valid_days || 7);
  if (!EMAIL.test(email) || email.length > 254) return failure('Invalid candidate email.', 400);
  if (!Number.isInteger(validDays) || validDays < 1 || validDays > 30) return failure('Invitation duration must be 1 to 30 days.', 400);
  const assessment = await db.prepare('SELECT d.id, v.question_payload_json FROM assessment_definitions d JOIN assessment_versions v ON v.id=d.current_version_id WHERE d.id=? AND d.status=?')
    .bind(assessmentId, 'published').first();
  if (!assessment || safeParse(assessment.question_payload_json,{}).format === 'hr-generalist-v1') return failure('This assessment is not published.', 404);
  const token = newToken();
  const at = nowIso();
  const expires = new Date(Date.now() + validDays * 86400000).toISOString();
  await db.prepare(
    'INSERT INTO invitations (id, definition_id, token_sha256, intended_email, status, issued_at, expires_at, created_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(id(), assessmentId, await tokenHash(token), email || null, 'issued', at, expires, at).run();
  await audit(db, 'admin', null, null, 'assessment.invitation_created');
  const origin = new URL(request.url).origin;
  return apiJson({ ok: true, invitation_url: origin + '/assessment?invite=' + token, expires_at: expires });
}

// Email is best-effort and must never delay or fail a candidate response.
function scheduleNotifications(context, env, db) {
  // The personality queue is separate: its result is never in `results`, so the occupational email never sees it.
  const task = Promise.all([notifyPendingResults(env, db).catch(() => {}), notifyPendingPersonality(env, db).catch(() => {})]);
  if (context && typeof context.waitUntil === 'function') context.waitUntil(task);
}

// Per-form score comparison (functions/lib/form-comparison.js). Graded attempts on versions that belong to a form.
async function adminFormComparison(db) {
  const rows = await db.prepare(
    'SELECT d.slug, d.title, f.form_label, v.version_label, f.active AS form_active, ' +
    'COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=a.candidate_id),1) AS attempt_number, ' +
    'r.overall_score, r.knowledge_score, r.reconciliation_score ' +
    'FROM attempts a JOIN assessment_forms f ON f.version_id=a.version_id AND f.definition_id=a.definition_id ' +
    'JOIN assessment_versions v ON v.id=a.version_id JOIN assessment_definitions d ON d.id=a.definition_id ' +
    "JOIN results r ON r.attempt_id=a.id WHERE a.status IN ('completed','timed_out')"
  ).all();
  // Live forms that have no results yet are listed too.
  const live = await db.prepare('SELECT d.slug, d.title, f.form_label, v.version_label, f.active AS form_active FROM assessment_forms f JOIN assessment_versions v ON v.id=f.version_id JOIN assessment_definitions d ON d.id=f.definition_id WHERE f.active=1').all();
  const graded = resultRows(rows);
  const placeholders = resultRows(live).filter((l) => !graded.some((g) => g.slug === l.slug && g.form_label === l.form_label && g.version_label === l.version_label && Number(g.form_active) === 1))
    .map((l) => ({ ...l, attempt_number: 0, overall_score: null }));
  return apiJson({ ok: true, generated_at: nowIso(), assessments: compareForms([...graded, ...placeholders]) });
}

// Before reading results, close expired attempts their owners never came back to, and repair finished
// attempts that are missing a stored result. Shared by the results list and the comparative report.
async function finalizeAttempts(db) {
  const overdue = await db.prepare('SELECT id, status, expires_at_ms FROM attempts WHERE status=? AND expires_at_ms<=? LIMIT 50')
    .bind('active', Date.now()).all();
  for (const a of resultRows(overdue)) await closeAttempt(db, a, Date.now(), null);
  // Personality attempts never have a results row by design; exclude them so they cannot crowd out real repairs.
  const missing=await db.prepare("SELECT a.id FROM attempts a LEFT JOIN results r ON r.attempt_id=a.id WHERE a.status IN ('completed','timed_out') AND r.attempt_id IS NULL AND a.definition_id NOT IN (SELECT id FROM assessment_definitions WHERE slug=?) LIMIT 100").bind(PERSONALITY_SLUG).all();
  for(const a of resultRows(missing))await gradeAndStore(db,a.id);
}

/* Candidate overview: every attempt grouped by person across assessments (functions/lib/candidate-overview.js).
   A person is matched by their ID number, decrypted here and turned into a keyed hash; the ID itself never leaves
   the server. Rows without a stored ID fall back to the email address. Read-only; one audit event. */
async function adminPeople(db, env) {
  if (typeof env.ASSESSMENT_ID_HASH_KEY !== 'string' || env.ASSESSMENT_ID_HASH_KEY.length < 32) return failure('Identity matching is not configured.', 503);
  await finalizeAttempts(db);
  const rows = resultRows(await db.prepare(
    'SELECT a.id AS attempt_id, a.status, a.started_at_ms, a.closed_at_ms, a.definition_id, d.slug, d.title, d.client_name, ' +
    'c.first_name, c.surname, c.email, c.id_number_encrypted, ' +
    'COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id),1) AS attempt_number, ' +
    '(SELECT f.form_label FROM assessment_forms f WHERE f.version_id=a.version_id LIMIT 1) AS form_label, ' +
    'r.overall_score, r.knowledge_score, r.reconciliation_score, r.critical_flags_json, ' +
    'dd.decision, dd.reason AS decision_reason, dd.decided_by, dd.created_at AS decision_at ' +
    'FROM attempts a JOIN candidates c ON c.id=a.candidate_id JOIN assessment_definitions d ON d.id=a.definition_id ' +
    'LEFT JOIN results r ON r.attempt_id=a.id LEFT JOIN assessment_decisions dd ON dd.attempt_id=a.id ' +
    'ORDER BY a.started_at_ms DESC LIMIT 5000'
  ).all());
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.ASSESSMENT_ID_HASH_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const keyed = async (text) => [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text)))].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
  for (const r of rows) {
    let material = null, basis = 'email';
    if (r.id_number_encrypted) {
      try { material = 'person-id-v1:' + await decryptPrivate(env, r.id_number_encrypted); basis = 'id'; } catch { material = null; }
    }
    if (!material) material = 'person-email-v1:' + String(r.email || '').trim().toLowerCase();
    r.person_key = await keyed(material);
    r.key_basis = basis;
    delete r.id_number_encrypted;
  }
  await audit(db, 'admin', 'assessment-admin', null, 'assessment.people_viewed');
  return apiJson({ ok: true, ...buildOverview(rows, { generatedAt: nowIso() }) });
}

async function adminList(db) {
  // Lazy-finalise expired attempts, including abandoned browser tabs.
  await finalizeAttempts(db);
  const [defs, attempts] = await db.batch([
    db.prepare("SELECT d.id,d.slug,d.client_name,d.title,d.status,d.duration_seconds,d.updated_at, (SELECT v.id FROM assessment_versions v WHERE v.definition_id=d.id ORDER BY v.created_at DESC,v.version_label DESC LIMIT 1) AS latest_version_id FROM assessment_definitions d ORDER BY d.updated_at DESC LIMIT 100"),
    db.prepare(
      'SELECT a.id, a.status, a.started_at_ms, a.expires_at_ms, a.closed_at_ms, c.first_name, c.surname, c.email, c.earliest_start_date, COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id),1) AS attempt_number, ' +
      'd.client_name, d.title, r.overall_score, r.knowledge_score, r.reconciliation_score, r.critical_flags_json, (SELECT f.form_label FROM assessment_forms f WHERE f.version_id=a.version_id LIMIT 1) AS form_label ' +
      'FROM attempts a JOIN candidates c ON c.id=a.candidate_id JOIN assessment_definitions d ON d.id=a.definition_id ' +
      'LEFT JOIN results r ON r.attempt_id=a.id ORDER BY a.started_at_ms DESC LIMIT 100'
    ),
  ]);
  return apiJson({ ok: true, definitions: resultRows(defs), attempts: resultRows(attempts).map((a) => ({
    ...a, critical_flags: safeParse(a.critical_flags_json, []), critical_flags_json: undefined,
  })) });
}

// Battery report: item-level review with stored (auditable) scores, plus saved workbook history.
async function batteryReport(db, a, attemptId) {
  const payloadObj = safeParse(a.question_payload_json, {});
  const rubric = safeParse(a.scoring_key_json, {});
  const answers = { mcq: safeParse(a.mcq_answers_json, {}), structured: safeParse(a.structured_answers_json, {}), workbook: safeParse(a.workbook_json, {}) };
  const graded = gradeBattery({ payload: payloadObj, key: rubric }, answers);
  const reviewed = await decisionAndNotes(db, attemptId, graded);
  const saves = await db.prepare('SELECT revision, saved_at_ms FROM workbook_snapshots WHERE attempt_id=? ORDER BY revision ASC LIMIT 200').bind(attemptId).all();
  // Order by insertion as well as time: created_at has one-second resolution, so two events in the
  // same second would otherwise come back in an arbitrary order.
  const auditEvents = await db.prepare('SELECT event_type,actor_type,created_at FROM audit_events WHERE attempt_id=? ORDER BY created_at, rowid LIMIT 300').bind(attemptId).all();
  await audit(db, 'admin', null, attemptId, 'assessment.report_viewed');
  return apiJson({
    ok: true,
    audit_events: resultRows(auditEvents),
    workbook_values: graded.workbook_values,
    workbook_source: payloadObj.workbook?.source || {},
    reconciliation_review: null,
    workbook_save_history: resultRows(saves),
    // Speed and accuracy, from the server's own timestamps and the same grading; never changes a score.
    speed_accuracy: a.status === 'active' ? null : speedAccuracy({
      items: graded.items, startedAtMs: Number(a.started_at_ms), closedAtMs: Number(a.closed_at_ms),
      limitSeconds: Math.round((Number(a.expires_at_ms) - Number(a.started_at_ms)) / 1000),
    }),
    // Page leaves, outside pastes and blocked copies; recorded only where integrity checks are on. Never changes a score.
    integrity: a.integrity_statement_version || a.integrity_json ? integritySummary(a.integrity_json, { closedAtMs: a.status === 'active' ? null : Number(a.closed_at_ms), expiresAtMs: Number(a.expires_at_ms), statementVersion: a.integrity_statement_version }) : null,
    candidate: { first_name: a.first_name, surname: a.surname, email: a.email },
    screening: publicScreening(a),
    assessment: { client_name: payloadObj._metadata?.client_name || a.client_name, title: payloadObj._metadata?.title || a.title, version: a.version_label, format: payloadObj.format, sheets: payloadObj.workbook?.sheets || null },
    attempt: { id: a.id, attempt_number:a.attempt_number||1, form_label: a.form_label||null, status: a.status, started_at_ms: a.started_at_ms, expires_at_ms: a.expires_at_ms, closed_at_ms: a.closed_at_ms, last_saved_at_ms: a.last_saved_at_ms },
    responses: answers,
    question_review: graded.items.map((i) => ({
      id: i.id, section: i.section, category: i.category, prompt: i.prompt, chosen: i.given ?? 'Not answered',
      expected: i.correctAnswer, correct: i.correct, awarded: i.awarded, points: i.points,
      ...(i.lines ? { lines: i.lines } : {}),
    })),
    result: a.overall_score === null ? null : {
      overall_score: a.overall_score, knowledge_score: a.knowledge_score, reconciliation_score: a.reconciliation_score,
      breakdown: safeParse(a.breakdown_json, {}), critical_flags: safeParse(a.critical_flags_json, []),
      interpretation: a.interpretation, graded_at: a.graded_at,
      // Every point is awarded by the server, so a submitted attempt is always scored.
      review: { notes: reviewed.notes, combined: reviewed.combined },
      score_status: reviewed.combined.status,
      decision: reviewed.decision,
    },
  });
}

/* The automatic score, the handoff evidence that produced it, and the separate hiring decision.
   A handoff is not a human mark any more: its per-criterion award and the marker that matched are
   reported so the score can be audited, and nothing here can change it. */
async function decisionAndNotes(db, attemptId, graded) {
  const notes = graded.items.filter((i) => i.note).map((i) => ({ id: i.id, awarded: i.awarded, points: i.points, ...i.note }));
  const decision = await db.prepare('SELECT decision, reason, decided_by, created_at FROM assessment_decisions WHERE attempt_id=?').bind(attemptId).first() || null;
  return {
    notes,
    decision,
    combined: combineScores({ overall_score: graded.overall_score, auto_scored_max: graded.auto_scored_max }),
  };
}

/* The human decision is its own record. It never edits a score. */
async function adminDecision(request, db, attemptId) {
  if (!/^[a-f0-9-]{36}$/i.test(attemptId)) return failure('Invalid attempt ID.', 400);
  const data = await requestJson(request);
  const decision = data.decision;
  if (!['advance', 'hold', 'not_advance'].includes(decision)) return failure('Invalid decision.', 400);
  const reason = String(data.reason || '').trim().slice(0, 1000);
  const decidedBy = String(data.decided_by || '').trim().slice(0, 120);
  if (reason.length < 8 || decidedBy.length < 2) return failure('A decision needs a reason and who decided it.', 400);
  const attempt = await db.prepare('SELECT id FROM attempts WHERE id=?').bind(attemptId).first();
  if (!attempt) return failure('Assessment result not found.', 404);
  await db.prepare('INSERT INTO assessment_decisions (id, attempt_id, decision, reason, decided_by, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(attempt_id) DO UPDATE SET decision=?, reason=?, decided_by=?, created_at=?')
    .bind(id(), attemptId, decision, reason, decidedBy, nowIso(), decision, reason, decidedBy, nowIso()).run();
  // The audit actor is the authenticated admin, never a name typed into the form: a caller could
  // otherwise write an arbitrary string into the audit trail. `decided_by` stays in its own column.
  await audit(db, 'admin', 'assessment-admin', attemptId, 'assessment.decision_recorded');
  return apiJson({ ok: true, decision });
}

async function adminReport(db, attemptId, env = {}) {
  if (!/^[a-f0-9-]{36}$/i.test(attemptId)) return failure('Invalid attempt ID.', 400);
  const a = await db.prepare(
    'SELECT a.id, a.status, a.started_at_ms, a.expires_at_ms, a.closed_at_ms, a.last_saved_at_ms, (SELECT f.form_label FROM assessment_forms f WHERE f.version_id=a.version_id LIMIT 1) AS form_label, COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id),1) AS attempt_number, a.integrity_json, a.integrity_statement_version, d.slug, ' +
    'a.mcq_answers_json, a.structured_answers_json, a.workbook_json, c.first_name, c.surname, c.email, c.contact_number, c.id_number_masked, c.earliest_start_date, c.first_day_confirmed, c.travel_mode, c.travel_description, c.own_transport, c.assignment_available, c.assignment_note, ' +
    'd.client_name, d.title, v.version_label, v.question_payload_json, v.scoring_key_json, ' +
    'r.overall_score, r.knowledge_score, r.reconciliation_score, r.breakdown_json, r.critical_flags_json, r.interpretation, r.graded_at ' +
    'FROM attempts a JOIN candidates c ON c.id=a.candidate_id ' +
    'JOIN assessment_definitions d ON d.id=a.definition_id JOIN assessment_versions v ON v.id=a.version_id ' +
    'LEFT JOIN results r ON r.attempt_id=a.id WHERE a.id=?'
  ).bind(attemptId).first();
  if (!a) return failure('Assessment result not found.', 404);
  if (isPersonalityPayload(safeParse(a.question_payload_json, {}))) {
    if (a.status === 'active' && Date.now() >= Number(a.expires_at_ms)) await closeAttempt(db, a, Date.now(), null);
    await audit(db, 'admin', null, attemptId, 'assessment.report_viewed');
    return apiJson(await personalityReportData(env, db, attemptId));
  }
  await audit(db, 'admin', null, attemptId, 'assessment.report_viewed');
  if (a.status === 'active' && Date.now() >= Number(a.expires_at_ms)) {
    await closeAttempt(db, a, Date.now(), null);
    return adminReport(db, attemptId, env);
  }
  if(['completed','timed_out'].includes(a.status) && a.overall_score===null){await gradeAndStore(db,a.id);return adminReport(db,attemptId,env);}
  if (isBatteryPayload(safeParse(a.question_payload_json, {}))) return await batteryReport(db, a, attemptId);
  const saves = await db.prepare('SELECT revision, saved_at_ms FROM workbook_snapshots WHERE attempt_id=? ORDER BY revision ASC LIMIT 200')
    .bind(attemptId).all();
  const scenario=safeParse(a.question_payload_json,{}).scenario;
  const workbook={...scenarioWorkingCells(scenario),...safeParse(a.workbook_json,{})};
  const rubric=safeParse(a.scoring_key_json,{});
  const auditEvents=await db.prepare('SELECT event_type,actor_type,created_at FROM audit_events WHERE attempt_id=? ORDER BY created_at LIMIT 300').bind(attemptId).all();
  return apiJson({
    ok: true,
    audit_events:resultRows(auditEvents),
    workbook_values:Object.fromEntries(Object.keys(workbook).map(ref=>[ref,calculateCell(workbook,ref)])),
    reconciliation_review:{expected_discrepancies:rubric.discrepancies,expected_actions:rubric.actions,expected_balance:rubric.corrected_balance},
    workbook_save_history: resultRows(saves),
    candidate: { first_name: a.first_name, surname: a.surname, email: a.email },
    screening: publicScreening(a),
    assessment: { client_name: safeParse(a.question_payload_json,{})._metadata?.client_name || a.client_name, title: safeParse(a.question_payload_json,{})._metadata?.title || a.title, version: a.version_label, scenario: safeParse(a.question_payload_json, {}).scenario },
    attempt: { id: a.id, attempt_number:a.attempt_number||1, form_label: a.form_label||null, status: a.status, started_at_ms: a.started_at_ms, expires_at_ms: a.expires_at_ms, closed_at_ms: a.closed_at_ms, last_saved_at_ms: a.last_saved_at_ms },
    responses: { mcq: safeParse(a.mcq_answers_json, {}), structured: safeParse(a.structured_answers_json, {}), workbook: safeParse(a.workbook_json, {}) },
    question_review: safeParse(a.question_payload_json, {}).questions?.map((q) => {
      const chosenId = safeParse(a.mcq_answers_json, {})[q.id] || null;
      const expectedId = safeParse(a.scoring_key_json, {}).mcq?.[q.id] || null;
      return {
        prompt: q.prompt,
        chosen: q.options.find((o) => o.id === chosenId)?.text || 'Not answered',
        expected: q.options.find((o) => o.id === expectedId)?.text || 'Not available',
        correct: chosenId !== null && chosenId === expectedId,
      };
    }) || [],
    result: a.overall_score === null ? null : {
      overall_score: a.overall_score, knowledge_score: a.knowledge_score, reconciliation_score: a.reconciliation_score,
      breakdown: safeParse(a.breakdown_json, {}), critical_flags: safeParse(a.critical_flags_json, []),
      interpretation: a.interpretation, graded_at: a.graded_at,
    },
  });
}

// Comparative client report content: one row per finished attempt with a stored result. Read-only; the
// private keys stay server-side except through this authenticated admin response, exactly as the
// per-attempt report does. One `assessment.comparison_viewed` audit event per open.
async function adminComparison(db, definitionId, searchParams, env) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(definitionId)) return failure('Invalid assessment.', 400);
  const definition = await db.prepare(
    "SELECT id, slug, client_name, title, duration_seconds, status, current_version_id FROM assessment_definitions WHERE id=?"
  ).bind(definitionId).first();
  if (!definition) return failure('Assessment not found.', 404);
  // 4.1.2: finalise overdue active attempts and repair finished attempts missing a result before reading.
  await finalizeAttempts(db);

  const rawAttempts = await db.prepare(
    'SELECT a.id, a.status, a.started_at_ms, a.expires_at_ms, a.closed_at_ms, ' +
    'a.integrity_json, a.integrity_statement_version, ' +
    'c.first_name, c.surname, c.earliest_start_date, c.first_day_confirmed, c.travel_mode, c.travel_description, c.own_transport, c.assignment_available, c.assignment_note, c.contact_number, ' +
    'd.client_name, d.title, d.duration_seconds, d.status AS definition_status, ' +
    'v.version_label, v.question_payload_json, v.scoring_key_json, a.mcq_answers_json, a.structured_answers_json, a.workbook_json, ' +
    'r.overall_score, r.knowledge_score, r.reconciliation_score, r.breakdown_json, r.critical_flags_json, r.interpretation, r.graded_at, ' +
    '(SELECT h.id_hash FROM assessment_identity_attempts h WHERE h.candidate_id=c.id AND h.definition_id=a.definition_id ORDER BY h.attempt_number DESC LIMIT 1) AS id_hash, ' +
    'COALESCE((SELECT h.attempt_number FROM assessment_identity_attempts h WHERE h.candidate_id=c.id AND h.definition_id=a.definition_id ORDER BY h.attempt_number DESC LIMIT 1),1) AS attempt_number, ' +
    '(SELECT f.form_label FROM assessment_forms f WHERE f.version_id=a.version_id LIMIT 1) AS form_label, ' +
    'dec.decision AS decision_value, dec.reason AS decision_reason, dec.decided_by AS decision_by, dec.created_at AS decision_at ' +
    'FROM attempts a JOIN candidates c ON c.id=a.candidate_id ' +
    'JOIN assessment_definitions d ON d.id=a.definition_id JOIN assessment_versions v ON v.id=a.version_id ' +
    "JOIN results r ON r.attempt_id=a.id LEFT JOIN assessment_decisions dec ON dec.attempt_id=a.id " +
    "WHERE a.definition_id=? AND a.status IN ('completed','timed_out') ORDER BY a.started_at_ms ASC"
  ).bind(definitionId).all();
  const attempts = [];
  for (const a of resultRows(rawAttempts)) {
    // The encrypted ID is dropped outright. Age is deliberately not derived: the candidate privacy notice
    // says the ID number links attempts and is masked in reports, and age has no place in a technical screen.
    const { id_number_encrypted, ...rest } = a;
    attempts.push({
      ...rest,
      decision: a.decision_value ? { decision: a.decision_value, reason: a.decision_reason, decided_by: a.decision_by, created_at: a.decision_at } : null,
    });
  }

  // Personality and other non-battery formats are refused with a clear message, never a partial model.
  const formatOf = (row) => safeParse(row?.question_payload_json, {})?.format;
  const formats = new Set(attempts.map(formatOf));
  if (attempts.length === 0 && definition.current_version_id) {
    const current = await db.prepare('SELECT question_payload_json FROM assessment_versions WHERE id=?').bind(definition.current_version_id).first();
    formats.add(formatOf(current));
  }
  if (formats.has('personality-v1')) return failure('Personality assessments are not comparative technical screens and cannot be built into a comparison report.', 400);
  for (const format of formats) {
    if (format !== 'battery-v2') return failure('Only battery-v2 assessments can be compared; this assessment uses the “' + String(format || 'unknown') + '” format.', 400);
  }

  const rawLimit = searchParams.get('limit');
  const limit = /^\d{1,2}$/.test(rawLimit || '') ? Number(rawLimit) : DEFAULT_LIMIT;
  try {
    const rawAttemptsParam = searchParams.get('attempts');
    let attemptIds;
    if (rawAttemptsParam) {
      const seen = new Set();
      attemptIds = rawAttemptsParam.split(',').map((s) => s.trim()).filter(Boolean)
        .filter((s) => { if (!/^[A-Za-z0-9_-]{1,64}$/.test(s)) throw new ComparisonError('Invalid attempt id in the selection.'); if (seen.has(s)) return false; seen.add(s); return true; });
    }
    const report = buildComparison({ definition, attempts, limit, attemptIds, generatedAt: nowIso() });
    // Summary row for every attempt in the pool, so the recruiter can build a manual selection without a
    // second endpoint. Deliberately slim: name, scores and availability only; no answers, no keys.
    const pool = poolAttempts(attempts).slice().sort(compareAttempts).map((a) => ({
      id: a.id,
      name: fullName(a),
      status: a.status,
      started_at_ms: a.started_at_ms,
      attempt_number: a.attempt_number || 1,
      form_label: a.form_label || null,
      overall_score: a.overall_score,
      knowledge_score: a.knowledge_score,
      practical_score: a.reconciliation_score,
      earliest_start_date: a.earliest_start_date || null,
    }));
    await audit(db, 'admin', 'assessment-admin', null, 'assessment.comparison_viewed');
    return apiJson({ ok: true, report, pool });
  } catch (error) {
    if (error instanceof ComparisonError) return failure(error.message, 400);
    throw error;
  }
}

// Personality answers are stored only in workplace_personality_attempts (encrypted), never in the
// attempts row. Submitting closes the attempt and returns a receipt with no scores.
async function savePersonality(context, env, db, attempt, data, submit) {
  if (data.attempt_id !== attempt.id) return apiJson({ok:false,session_changed:true,message:'This tab belongs to another assessment session.'},409);
  if (!personalityOpen(env)) return failure('This assessment is not open right now. Your saved answers have been retained.', 409);
  let spec;
  try { spec = personalitySpec(safeParse(attempt.question_payload_json, {}), safeParse(attempt.scoring_key_json, {})); } catch { return failure('This assessment needs a content review. Your saved answers have been retained.', 503); }
  const written = await writePersonalityAttempt(env, {attemptId: attempt.id, candidateId: attempt.candidate_id, revision: Number(data.save_revision), answers: data.answers || {}, submit, spec});
  if (written.error === 'invalid') return failure('Invalid answers.', 400);
  if (written.error === 'empty') return failure('Answer at least one statement before you submit.', 400);
  if (written.error === 'incomplete') return failure('Answer all 50 statements before you submit. The reasoning questions can be left blank.', 400);
  if (written.error) return apiJson({ok:false,conflict:true,message:'Another save was completed. Reload your saved answers before continuing.'},409);
  const now = Date.now();
  if (!submit) {
    await db.prepare('UPDATE attempts SET last_saved_at_ms=?, updated_at=? WHERE id=?').bind(now, nowIso(), attempt.id).run();
    return apiJson({ok:true, save_revision: written.revision, saved_at_ms: now, server_now_ms: now});
  }
  await db.prepare("UPDATE attempts SET status='completed', closed_at_ms=?, last_saved_at_ms=?, updated_at=? WHERE id=? AND status='active'").bind(now, now, nowIso(), attempt.id).run();
  await audit(db, 'candidate', attempt.candidate_id, attempt.id, 'assessment.submitted');
  scheduleNotifications(context, env, db);
  return await completionResponse(db, attempt.id, 'completed');
}

// One page-integrity event from the candidate's browser. Times come from the server clock, so the browser cannot
// shorten a recorded absence; it can only fail to report one. Only active attempts with integrity checks record.
const INTEGRITY_CAP = 5000;
async function recordIntegrity(request, db, attempt) {
  if (request.method !== 'POST') return failure('Method not allowed.', 405);
  const data = await requestJson(request);
  if (data.attempt_id !== attempt.id) return failure('This tab belongs to another assessment session.', 409);
  if (!integrityOn(attempt.slug) || isPersonalityPayload(safeParse(attempt.question_payload_json, {}))) return apiJson({ ok: true, recorded: false });
  if (!INTEGRITY_EVENTS.includes(data.event)) return failure('Invalid integrity event.', 400);
  const now = Date.now();
  const j = "COALESCE(integrity_json,'{}')";
  const n = (path) => `COALESCE(json_extract(${j},'${path}'),0)`;
  const live = "WHERE id=? AND status='active' AND expires_at_ms>?";
  let statement;
  if (data.event === 'left') statement = db.prepare(`UPDATE attempts SET integrity_json=json_set(${j},'$.leaves',${n('$.leaves')}+1,'$.away_since',?) ${live} AND json_extract(${j},'$.away_since') IS NULL AND ${n('$.leaves')}<?`).bind(now, attempt.id, now, INTEGRITY_CAP);
  else if (data.event === 'back') {
    const gap = `(?-json_extract(${j},'$.away_since'))`;
    statement = db.prepare(`UPDATE attempts SET integrity_json=json_remove(json_set(${j},'$.away_ms',${n('$.away_ms')}+${gap},'$.longest_ms',max(${n('$.longest_ms')},${gap}),'$.long_leaves',${n('$.long_leaves')}+(CASE WHEN ${gap}>=? THEN 1 ELSE 0 END)),'$.away_since') ${live} AND json_extract(${j},'$.away_since') IS NOT NULL`).bind(now, now, now, LONG_LEAVE_MS, attempt.id, now);
  } else {
    const path = data.event === 'paste' ? '$.pastes' : '$.copy_blocked';
    statement = db.prepare(`UPDATE attempts SET integrity_json=json_set(${j},'${path}',${n(path)}+1) ${live} AND ${n(path)}<?`).bind(attempt.id, now, INTEGRITY_CAP);
  }
  const changed = await statement.run();
  return apiJson({ ok: true, recorded: Boolean(changed?.meta?.changes) });
}

export async function onRequest(context) {
  const { request, env } = context;
  const dbError = requireDatabase(env);
  if (dbError) return dbError;
  const segments = route(request);
  const operation = segments.join('/');
  const write = request.method === 'POST';
  if (write && !sameOrigin(request)) return failure('Cross-site request blocked.', 403);
  try {
    const db = env.ASSESSMENT_DB;
    const throttled = START_THROTTLE_ENABLED ? ['invite','start','admin/login'] : ['invite','admin/login'];
    if (throttled.includes(operation)) {
      const limited = await publicRateLimit(request,db,operation);
      if (limited) return limited;
    }

    if (operation === 'catalog' && request.method === 'GET') return await assessmentCatalog(db, new URL(request.url).searchParams.get('slug'), env);
    if (operation === 'invite' && request.method === 'GET') return await inviteMeta(request, db);
    if (operation === 'start' && write) return await startAttempt(request, db, env);

    if (operation === 'admin/login' && write) return await assessmentLogin(request,env);
    if (segments[0] === 'admin') {
      const deny = await requireAdmin(request, env);
      if (deny) return deny;
      if (write && request.headers.get(HEADER) !== '1') return failure('Invalid admin request.', 403);
      if (operation === 'admin/session' && request.method === 'GET') return apiJson({ok:true,loggedIn:true});
      if (operation === 'admin/list' && request.method === 'GET') {
        const list = await adminList(db);
        scheduleNotifications(context, env, db);
        return list;
      }
      if (operation === 'admin/forms' && request.method === 'GET') return await adminFormComparison(db);
      if (operation === 'admin/people' && request.method === 'GET') return await adminPeople(db, env);
      if (segments[1] === 'comparison' && segments[2] && segments.length === 3 && request.method === 'GET') {
        return await adminComparison(db, segments[2], new URL(request.url).searchParams, env);
      }
      if (operation === 'admin/draft' && write) return await adminDraft(request,db);
      if (segments.length===3 && segments[1]==='draft' && request.method==='GET') return await adminReadDraft(db,segments[2]);
      if (operation === 'admin/publish' && write) return await adminPublish(request, db);
      if (operation === 'admin/invite' && write) return await adminInvite(request, db);
      if (segments[1] === 'decision' && segments[2] && write) return await adminDecision(request, db, segments[2]);
      if (segments[1] === 'report' && segments[2] && request.method === 'GET') return await adminReport(db, segments[2], env);
      return failure('Admin endpoint not found.', 404);
    }

    if (!['me', 'save', 'submit', 'integrity'].includes(operation)) return failure('Endpoint not found.', 404);
    const attempt = await candidateAttempt(request, db);
    if (!attempt) return failure('Session not found. Contact your recruiter.', 401);
    const expectedId=new URL(request.url).searchParams.get('attempt_id');
    if(expectedId && expectedId!==attempt.id)return failure('This tab belongs to another assessment session.',409);
    const invite=new URL(request.url).searchParams.get('invite');
    if(invite){
      const matches=isToken(invite) && await db.prepare('SELECT id FROM invitations WHERE id=? AND token_sha256=?').bind(attempt.invitation_id,await tokenHash(invite)).first();
      if(!matches)return failure('Invitation does not match this session.',401);
    }

    if (operation === 'integrity') return await recordIntegrity(request, db, attempt);
    const status = await closeAttempt(db, attempt, Date.now(), null);
    if (status !== 'active') scheduleNotifications(context, env, db);
    const personality = isPersonalityPayload(safeParse(attempt.question_payload_json, {}));
    if (operation === 'me' && request.method === 'GET') {
      if(status!=='active')return await completionResponse(db,attempt.id,status);
      const fresh = await candidateAttempt(request,db);
      return apiJson({ ok: true, ...attemptView({ ...fresh, status }, personality ? await personalityDraftView(env, attempt.id, attempt.candidate_id) : null) });
    }
    if (!write) return failure('Method not allowed.', 405);
    if (status !== 'active') return operation === 'submit' ? await completionResponse(db,attempt.id,status) : failure('Your assessment has closed. Your saved answers have been retained.', 409);

    const data = await requestJson(request);
    if (personality) return await savePersonality(context, env, db, attempt, data, operation === 'submit');
    const response = await saveProgress(db, attempt, data, operation === 'submit');
    if (operation === 'submit') {
      scheduleNotifications(context, env, db);
      if(response.status===200){const receipt=await response.json();return await completionResponse(db,attempt.id,receipt.status);}
    }
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
