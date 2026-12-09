/* Comparative assessment report — pure content builder. No D1, no network, no browser APIs.
 *
 * Assembles everything a client-facing comparative report needs from stored attempt data, per
 * candidate, per section and per question, so a recruiter reviews and exports content instead of
 * re-typing it. Layout, typography and the client PDF are deliberately out of scope.
 *
 * Every section of the report is tagged by where its content comes from:
 *   [DB]        stored exactly as recorded in D1 (never recalculated for display)
 *   [DERIVED]   computed deterministically from the stored data
 *   [RECRUITER] typed by a person and kept in page state; never written server-side (v1)
 *   [CV]        comes from the candidate's CV; also a recruiter field, never parsed here
 *
 * Nothing in this module infers age, personality, honesty or motivation. The masked ID exposes a
 * birth date and age has no role in a technical screen, so ages are deliberately not produced.
 * The scores shown are the stored ones; a fresh regrade is reported in the data-quality notes when
 * it differs and is never used to alter the published numbers.
 */
import { gradeBattery } from './battery.js';
import { integritySummary } from '../../src/assessments/integrity.js';
import { speedAccuracy } from './speed-accuracy.js';
import { publicScreening } from './candidate-privacy.js';

export const REPORT_VERSION = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 12;
export const RECOMMENDATION_OPTIONS = ['Interview', 'Interview with verification', 'Reserve', 'Do not prioritise', 'Withdrawn', 'Not set'];

/* A caller-facing error whose message is safe to show in the admin UI. */
export class ComparisonError extends Error {}

const round1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null);
const pct = (e, m) => (m ? round1((e / m) * 100) : 0);

export const safeParse = (value, fallback) => {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value ?? fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};

/* Person identity: keyed ID hash first; normalised name only when no hash exists for the attempt. */
export function normalizeName(value) {
  return String(value || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function fullName(row) {
  return `${row?.first_name || ''} ${row?.surname || ''}`.trim();
}

export function personKey(row) {
  const hash = row?.id_hash ? String(row.id_hash).trim() : '';
  if (hash) return 'id:' + hash;
  return 'name:' + normalizeName(fullName(row));
}

const asNumber = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

/* Best result first, then practical, then knowledge, then earliest start. The published order of the shortlist. */
export function compareAttempts(a, b) {
  return (asNumber(b.overall_score, 0) - asNumber(a.overall_score, 0))
    || (asNumber(b.reconciliation_score, 0) - asNumber(a.reconciliation_score, 0))
    || (asNumber(b.knowledge_score, 0) - asNumber(a.knowledge_score, 0))
    || (asNumber(a.started_at_ms, 0) - asNumber(b.started_at_ms, 0))
    || String(a.id).localeCompare(String(b.id));
}

const POOL_STATUSES = new Set(['completed', 'timed_out']);

/* Every attempt of the chosen assessment that is finished (timed-out submissions are graded automatically)
   and has a stored result. Active attempts are not considered. `attempts` is the raw attempt rows. */
export function poolAttempts(attempts) {
  return (attempts || []).filter((a) => POOL_STATUSES.has(a?.status) && a?.overall_score !== null && a?.overall_score !== undefined);
}

/* Default selection: the highest stored result per person, top N, with an ordered shortlist. */
export function selectDefault(pool, limit = DEFAULT_LIMIT) {
  const bestByPerson = new Map();
  for (const a of pool) {
    const key = personKey(a);
    const current = bestByPerson.get(key);
    if (!current || compareAttempts(a, current) < 0) bestByPerson.set(key, a);
  }
  const ranked = [...bestByPerson.values()].sort(compareAttempts);
  const n = Math.min(Math.max(1, limit | 0 || DEFAULT_LIMIT), MAX_LIMIT);
  const shown = ranked.slice(0, n);
  const outside = ranked.slice(n, n + 5).map((a, index) => ({
    rank: n + index + 1,
    name: fullName(a),
    overall_score: asNumber(a.overall_score, null),
    knowledge_score: asNumber(a.knowledge_score, null),
    practical_score: asNumber(a.reconciliation_score, null),
  }));
  return { shown, outside, uniquePeople: ranked.length };
}

/* Manual selection: any attempts from the pool, max 12, in the recruiter's chosen order. Unknown ids are refused. */
export function selectManual(pool, attemptIds) {
  const ids = (attemptIds || []).map((s) => String(s).trim()).filter(Boolean);
  if (ids.length === 0) return { shown: [], outside: [], uniquePeople: 0, unknown: [] };
  if (ids.length > MAX_LIMIT) throw new ComparisonError(`A report can show at most ${MAX_LIMIT} attempts. You chose ${ids.length}.`);
  const byId = new Map(pool.map((a) => [a.id, a]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length) throw new ComparisonError(`These attempts are not finished attempts on this assessment: ${unknown.join(', ')}.`);
  const people = new Map();
  for (const a of pool) people.set(personKey(a), true);
  return { shown: ids.map((id) => byId.get(id)), outside: [], uniquePeople: people.size, unknown: [] };
}

/* ---- per-item grading -------------------------------------------------- */

const itemResult = (item) => {
  if (!item) return 'not_answered';
  if (item.correct === null || item.correct === undefined) return 'not_answered';
  const awarded = asNumber(item.awarded, 0);
  const points = asNumber(item.points, 0);
  if (points > 0 && awarded > 0 && awarded < points) return 'partial';
  return item.correct ? 'correct' : 'incorrect';
};

const answersOf = (attempt) => ({
  mcq: safeParse(attempt.mcq_answers_json, {}),
  structured: safeParse(attempt.structured_answers_json, {}),
  workbook: safeParse(attempt.workbook_json, {}),
});

const flatItems = (payload) => {
  const sections = Array.isArray(payload?.sections) ? payload.sections : [];
  const items = [];
  sections.forEach((section, sectionIndex) => {
    (section?.items || []).forEach((item) => {
      items.push({ item, section, sectionIndex });
    });
  });
  return items;
};

/* Choice codes use the 1-based position of the chosen choice inside *this form's* choices array.
   A parallel form may reorder or reword its options, so codes are form-local. `0` means unanswered. */
const choiceCode = (choices, choiceId) => {
  if (!choiceId) return '-';
  const index = choices.findIndex((c) => c.id === choiceId);
  return index >= 0 ? String(index + 1) : '?';
};

/* Mirror of the line-matching choice used by gradeBattery: the answer key keeps one canonical answer
   plus optional alternatives, and the best-scoring key wins. Reported here so the compact code reflects
   the same per-line verdict the score used. */
const bestMatchKey = (item, keyEntry, chosen) => {
  const score = (k) => item.lines.reduce((n, l) => n + (chosen[l.id] && chosen[l.id] === k[l.id] ? 1 : 0), 0);
  const keys = [keyEntry?.answer, ...(Array.isArray(keyEntry?.alternatives) ? keyEntry.alternatives.map((alt) => ({ ...keyEntry.answer, ...alt })) : [])]
    .filter((k) => k && typeof k === 'object');
  if (!keys.length) return null;
  let best = keys[0];
  for (const k of keys) if (score(k) > score(best)) best = k;
  return best;
};

const matchDetail = (payload, key, item, answers) => {
  if (item.type !== 'match' || !Array.isArray(item.lines) || !Array.isArray(item.choices)) return null;
  const chosen = (answers.structured && answers.structured.match && answers.structured.match[item.id]) || {};
  const keyItem = key?.items?.[item.id] || {};
  const best = bestMatchKey(item, keyItem, chosen);
  const lineOf = (l) => item.choices.find((c) => c.id === chosen[l.id]) || null;
  const expectedOf = (l) => (best ? item.choices.find((c) => c.id === best[l.id]) || null : null);
  const lines = item.lines.map((l) => {
    const given = lineOf(l);
    const expected = expectedOf(l);
    return {
      id: l.id,
      ref: l.ref ?? null,
      doc: l.doc ?? null,
      given: given ? given.text : null,
      expected: expected ? expected.text : null,
      ok: Boolean(best) && chosen[l.id] === best[l.id],
    };
  });
  return {
    lines,
    line_code: item.lines.map((l) => choiceCode(item.choices, chosen[l.id])).join(''),
    expected_code: best ? item.lines.map((l) => choiceCode(item.choices, best[l.id])).join('') : '',
    legend: item.choices.map((c, index) => ({ code: String(index + 1), text: c.text })),
  };
};

/* ---- main builder -------------------------------------------------------- */

export function buildComparison({ definition, attempts, limit = DEFAULT_LIMIT, attemptIds = undefined, generatedAt } = {}) {
  if (!definition || !definition.id) throw new ComparisonError('An assessment is required.');
  const n = Math.min(Math.max(1, asNumber(limit, DEFAULT_LIMIT) || DEFAULT_LIMIT), MAX_LIMIT);
  const pool = poolAttempts(attempts);
  const selection = attemptIds && attemptIds.length
    ? selectManual(pool, attemptIds)
    : { ...selectDefault(pool, n), method: 'default_top_n' };
  if (!selection.method) selection.method = 'manual';

  const shown = selection.shown;
  const ranked = [...shown].sort(compareAttempts);
  const rankById = new Map(ranked.map((a, index) => [a.id, index + 1]));

  /* First pass: grade every shown attempt on its own form. */
  const perAttempt = shown.map((a) => {
    const payload = safeParse(a.question_payload_json, {});
    const key = safeParse(a.scoring_key_json, {});
    const answers = answersOf(a);
    let graded = null;
    let regradeError = null;
    try {
      graded = gradeBattery({ payload, key }, answers);
    } catch (error) {
      regradeError = error?.message || String(error);
    }
    const items = graded?.items || [];
    const flat = flatItems(payload);
    const positions = items.map((item, index) => {
      const source = flat[index];
      return {
        position: index + 1,
        itemId: item.id,
        sectionTitle: item.section,
        category: item.category,
        type: item.type,
        points: item.points,
        level: item.level || null,
        prompt: item.prompt,
        sectionIndex: source ? source.sectionIndex : null,
        sectionId: source?.section?.id || null,
        result: itemResult(item),
        awarded: asNumber(item.awarded, 0),
        given: item.given ?? null,
        correctAnswer: item.correctAnswer ?? '',
        match: source ? matchDetail(payload, key, source.item, answers) : null,
      };
    });
    return { attempt: a, payload, key, answers, graded, regradeError, positions };
  });

  /* Canonical question order: the first shown candidate's form order. */
  const first = perAttempt[0] || null;
  const questionCount = first ? first.positions.length : Math.max(0, ...perAttempt.map((p) => p.positions.length));
  const questions = [];
  for (let position = 1; position <= questionCount; position += 1) {
    const entries = perAttempt.map((p) => p.positions.find((it) => it.position === position) || null);
    const lead = entries.find(Boolean);
    if (!lead) continue;
    const prompts = entries.map((e) => e?.prompt).filter((p) => p !== undefined);
    const taskPrompt = perAttempt[0]?.positions.find((it) => it.position === position)?.prompt ?? lead.prompt;
    questions.push({
      position,
      section: lead.sectionTitle,
      category: lead.category,
      type: lead.type,
      points: lead.points,
      task_prompt: taskPrompt,
      wording_differs: new Set(prompts).size > 1,
      candidates: perAttempt.map((p, i) => {
        const e = entries[i];
        const a = p.attempt;
        return {
          attempt_id: a.id,
          name: fullName(a),
          form_label: a.form_label || null,
          version_label: a.version_label || null,
          item_id: e?.itemId ?? null,
          prompt: e?.prompt ?? null,
          recorded_answer: e?.given ?? null,
          expected_answer: e?.correctAnswer ?? null,
          result: e ? e.result : 'not_answered',
          awarded: e ? e.awarded : 0,
          points: e ? e.points : lead.points,
          ...(e?.match ? { line_detail: e.match.lines, line_code: e.match.line_code, expected_code: e.match.expected_code, line_legend: e.match.legend } : {}),
        };
      }),
      correct_count: entries.filter((e) => e?.result === 'correct').length,
    });
  }

  /* Distinctive strengths and notable gaps, relative to the other compared candidates. */
  const correctAt = questions.map((q) => q.candidates.map((c) => c.result === 'correct'));
  const strengthPositions = new Map();
  const gapPositions = new Map();
  perAttempt.forEach((p, i) => { strengthPositions.set(p.attempt.id, []); gapPositions.set(p.attempt.id, []); });
  questions.forEach((q, qi) => {
    const isCorrect = correctAt[qi];
    const totalCorrect = isCorrect.filter(Boolean).length;
    const nOthers = isCorrect.length - 1;
    if (nOthers <= 0) return;
    isCorrect.forEach((mine, i) => {
      const othersCorrect = totalCorrect - (mine ? 1 : 0);
      const p = perAttempt[i];
      if (mine && othersCorrect < nOthers / 2) strengthPositions.get(p.attempt.id).push(q.position);
      if (!mine && othersCorrect > nOthers / 2) gapPositions.get(p.attempt.id).push(q.position);
    });
  });

  /* Per-question result tallies per candidate. */
  const candidates = perAttempt.map((p, index) => {
    const a = p.attempt;
    const positions = p.positions;
    const itemsCorrect = positions.filter((it) => it.result === 'correct').length;
    const incorrect = positions.filter((it) => it.result === 'incorrect').map((it) => it.position);
    const partial = positions.filter((it) => it.result === 'partial').map((it) => it.position);
    const notAnswered = positions.filter((it) => it.result === 'not_answered').map((it) => it.position);
    const storedBreakdown = safeParse(a.breakdown_json, null);
    const storedCategories = storedBreakdown?.categories || null;
    const storedSections = Array.isArray(storedBreakdown?.sections) ? storedBreakdown.sections : null;
    const timeLimit = Math.max(0, Math.round((asNumber(a.expires_at_ms, 0) - asNumber(a.started_at_ms, 0)) / 1000));
    const closed = asNumber(a.closed_at_ms, null) ?? asNumber(a.expires_at_ms, asNumber(a.started_at_ms, 0));
    const timeUsed = Math.max(0, Math.min(timeLimit || Infinity, Math.round((closed - asNumber(a.started_at_ms, 0)) / 1000)));
    const hasIntegrity = Boolean(a.integrity_statement_version || a.integrity_json);
    const integrity = hasIntegrity
      ? integritySummary(a.integrity_json, { closedAtMs: closed, expiresAtMs: asNumber(a.expires_at_ms, null), statementVersion: a.integrity_statement_version || null })
      : null;
    const speed = p.graded ? speedAccuracy({
      items: p.graded.items,
      startedAtMs: asNumber(a.started_at_ms, 0),
      closedAtMs: closed,
      limitSeconds: timeLimit || null,
    }) : null;
    return {
      rank: rankById.get(a.id),
      display_order: index + 1,
      attempt_id: a.id,
      attempt_number: asNumber(a.attempt_number, 1) || 1,
      form_label: a.form_label || null,
      version_label: a.version_label || null,
      status: a.status,
      first_name: a.first_name || '',
      surname: a.surname || '',
      name: fullName(a),
      // [DB] age is computed server-side from the encrypted ID number at the report date and passed in;
      // the birth date and the ID number itself are never part of this model.
      age: asNumber(a.age, null),
      age_as_of: typeof a.age_as_of === 'string' ? a.age_as_of
        : (generatedAt ? String(generatedAt).slice(0, 10) : null),
      scores: {
        // [DB] stored exactly as recorded; a regrade difference is reported, never applied.
        overall: asNumber(a.overall_score, null),
        knowledge: asNumber(a.knowledge_score, null),
        practical: asNumber(a.reconciliation_score, null),
        breakdown: storedBreakdown,
        critical_flags: safeParse(a.critical_flags_json, []),
        interpretation: a.interpretation || null,
        graded_at: a.graded_at || null,
      },
      time: {
        started_at_ms: asNumber(a.started_at_ms, null),
        closed_at_ms: asNumber(a.closed_at_ms, null),
        expires_at_ms: asNumber(a.expires_at_ms, null),
        time_used_seconds: timeUsed,
        time_limit_seconds: timeLimit || null,
        time_used_percent: timeLimit ? pct(timeUsed, timeLimit) : null,
      },
      speed_accuracy: speed,
      integrity,
      integrity_recorded: hasIntegrity,
      screening: publicScreening(a),
      decision: a.decision ? { decision: a.decision.decision || null, reason: a.decision.reason || null, decided_by: a.decision.decided_by || null, created_at: a.decision.created_at || null } : null,
      regrade: p.graded ? {
        overall_score: p.graded.overall_score,
        knowledge_score: p.graded.knowledge_score,
        practical_score: p.graded.reconciliation_score,
        matches_stored: p.graded.overall_score === asNumber(a.overall_score, NaN) && p.graded.knowledge_score === asNumber(a.knowledge_score, NaN) && p.graded.reconciliation_score === asNumber(a.reconciliation_score, NaN),
      } : { error: p.regradeError || 'Could not regrade saved answers.' },
      derived: {
        items_correct: itemsCorrect,
        items_total: positions.length,
        incorrect,
        partial,
        not_answered: notAnswered,
        distinctive_strengths: strengthPositions.get(a.id) || [],
        notable_gaps: gapPositions.get(a.id) || [],
      },
      recruiter: {
        // [RECRUITER] / [CV] — kept in page state and in the exported JSON only; never written server-side.
        recommendation: 'Not set',
        withdrawal_reason: '',
        cv_summary: '',
        location: '',
        interview_focus: '',
      },
    };
  });

  /* Per-section matrix. Stored breakdown sections align by position; fall back to the regrade when absent. */
  const sectionCount = first ? (Array.isArray(first.payload?.sections) ? first.payload.sections.length : 0) : 0;
  const sections = [];
  for (let sectionIndex = 0; sectionIndex < sectionCount; sectionIndex += 1) {
    const leadSection = first.payload.sections[sectionIndex];
    const categories = [...new Set((leadSection?.items || []).map((item) => item.category))];
    const rows = perAttempt.map((p) => {
      const it = p.positions.filter((pos) => pos.sectionIndex === sectionIndex);
      const gradedEarned = it.reduce((sum, pos) => sum + pos.awarded, 0);
      const gradedMax = it.reduce((sum, pos) => sum + pos.points, 0);
      const stored = Array.isArray(safeParse(p.attempt.breakdown_json, null)?.sections) ? safeParse(p.attempt.breakdown_json, null).sections[sectionIndex] : null;
      const earned = stored ? asNumber(stored.earned, gradedEarned) : gradedEarned;
      const max = stored ? asNumber(stored.max, gradedMax) : gradedMax;
      return {
        attempt_id: p.attempt.id,
        name: fullName(p.attempt),
        section_title: stored?.title || leadSection.title,
        earned,
        max,
        percent: max ? pct(earned, max) : 0,
      };
    });
    sections.push({
      position: sectionIndex + 1,
      title: leadSection.title,
      category_mix: categories,
      mixed_categories: categories.length > 1,
      candidates: rows,
    });
  }

  /* ---- data quality notes: factual, automatic, never alarming ------------ */
  const data_quality = [];
  const note = (code, message, candidates_involved) => data_quality.push({ code, message, ...(candidates_involved && candidates_involved.length ? { candidates: candidates_involved } : {}) });

  const formLabels = new Set(shown.map((a) => a.form_label).filter(Boolean));
  const versionLabels = new Set(shown.map((a) => a.version_label).filter(Boolean));
  if (formLabels.size > 1 || versionLabels.size > 1) {
    note('forms_not_equated', 'Candidates took different parallel forms of this assessment. The forms share a blueprint by position but have not been statistically equated, so scores across forms are comparable in content, not in difficulty guarantee.');
  }

  const leadItems = first ? flatItems(first.payload).map(({ item }) => item) : [];
  const rawMax = leadItems.reduce((acc, item) => { acc[item.category] = (acc[item.category] || 0) + item.points; return acc; }, {});
  const capped = Array.isArray(first?.payload?.sections) && first.payload.sections.some((s) => Number.isInteger(s?.cap));
  const rawParts = [];
  if (Number.isFinite(rawMax.knowledge)) rawParts.push(`${rawMax.knowledge} knowledge`);
  if (Number.isFinite(rawMax.reconciliation)) rawParts.push(`${rawMax.reconciliation} practical`);
  if (rawParts.length) {
    note('raw_vs_scaled', `Raw section points total ${rawParts.join(' and ')}, while the published component scores are scaled to 40 knowledge and 60 practical.${capped ? ' At least one section declares a cap, so the composite total is a plain sum of points rather than a 40/60 weighting.' : ''} Stored scores are shown as recorded and are not recalculated.`);
  }
  const mixedSections = sections.filter((s) => s.mixed_categories).map((s) => s.title);
  if (mixedSections.length) {
    note('mixed_category_sections', `These sections mix knowledge and practical items: ${mixedSections.join('; ')}. Category points are attributed per item, not per section.`);
  }

  const drifted = perAttempt.filter((p) => p.graded && p.graded.overall_score !== asNumber(p.attempt.overall_score, NaN));
  for (const p of drifted) {
    note('regrade_drift', `A fresh regrade of the saved answers gives ${p.graded.overall_score}/100 while the stored result records ${asNumber(p.attempt.overall_score, null)}/100. The stored result is shown; both are recorded here.`, [fullName(p.attempt)]);
  }
  const regradeFailed = perAttempt.filter((p) => !p.graded);
  for (const p of regradeFailed) {
    note('regrade_unavailable', 'The saved answers could not be regraded automatically; item-level evidence is omitted for this candidate.', [fullName(p.attempt)]);
  }

  const itemMismatchPositions = [];
  for (let position = 1; position <= questionCount; position += 1) {
    const ids = new Set(perAttempt.map((p) => p.positions.find((it) => it.position === position)?.itemId).filter(Boolean));
    const types = new Set(perAttempt.map((p) => p.positions.find((it) => it.position === position)?.type).filter(Boolean));
    if (ids.size > 1 || types.size > 1) itemMismatchPositions.push({ position, ids: [...ids], types: [...types] });
  }
  if (itemMismatchPositions.length) {
    note('item_mismatch_at_position', `Item ids or types differ at the same position across forms at positions ${itemMismatchPositions.map((m) => m.position).join(', ')}. Items are aligned by position, which is the blueprint the forms share.`, []);
  }

  const integrityMissing = candidates.filter((c) => !c.integrity_recorded).map((c) => c.name);
  if (integrityMissing.length) {
    note('integrity_missing', `No page-integrity record exists for ${integrityMissing.join(', ')}. Absence of a record is not evidence that no interruptions happened; it means nothing was recorded for those sessions.`, integrityMissing);
  }

  const byNormalized = new Map();
  for (const a of pool) {
    const name = normalizeName(fullName(a));
    if (!byNormalized.has(name)) byNormalized.set(name, new Set());
    byNormalized.get(name).add(personKey(a));
  }
  const sharedNames = [...byNormalized.entries()].filter(([, people]) => people.size > 1).map(([name]) => name);
  if (sharedNames.length) {
    note('shared_name', 'Different people in this pool share a normalised name (lower case, accents and punctuation removed): ' + sharedNames.join('; ') + '. Selection by keyed ID hash is unaffected; name fallback rows were collapsed only when no hash exists.');
  }

  const ageMissing = candidates.filter((c) => c.age === null || c.age === undefined).map((c) => c.name);
  if (ageMissing.length && shown.length) {
    note('age_unavailable', `Age could not be derived for ${ageMissing.join(', ')} (no stored ID number to decrypt, or it was not a plausible date). No age is shown for them; the rest of the report is unaffected.`, ageMissing);
  }

  const timedOut = shown.filter((a) => a.status === 'timed_out').map(fullName);
  if (timedOut.length) {
    note('timed_out_included', `These attempts ran out of time and were graded automatically; they are included as recorded: ${timedOut.join(', ')}.`, timedOut);
  }

  if (!shown.length) {
    note('no_finished_attempts', 'No finished attempt with a stored result exists yet for this assessment.');
  }

  selection.pool_size = pool.length;
  selection.unique_people = selection.uniquePeople;
  selection.shown = shown.length;
  selection.limit = n;
  delete selection.uniquePeople;

  return {
    report_version: REPORT_VERSION,
    generated_at: generatedAt || new Date().toISOString(),
    assessment: {
      id: definition.id,
      slug: definition.slug || null,
      client_name: first?.payload?._metadata?.client_name || definition.client_name || null,
      title: first?.payload?._metadata?.title || definition.title || null,
      duration_seconds: asNumber(definition.duration_seconds, null),
      definition_status: definition.status || null,
    },
    selection: {
      method: selection.method,
      pool_size: selection.pool_size,
      unique_people: selection.unique_people,
      shown: selection.shown,
      limit: selection.limit,
      ordering: 'overall desc, practical desc, knowledge desc, earliest start',
      source: 'Talent Tree assessment database (finished attempts with a stored result)',
      outside: selection.outside,
    },
    cover: {
      role_title: first?.payload?._metadata?.title || definition.title || null, // [DB] recruiter overrides with role_label
      client_name: definition.client_name || null,                              // [DB]
      confidential_label: 'CONFIDENTIAL / CLIENT ASSESSMENT',                  // fixed
      report_date: null,                                                        // [RECRUITER]
    },
    recruiter: {
      // [RECRUITER] page-state inputs; exported in the JSON, never stored server-side in v1.
      report_date: '',
      role_label: '',
      executive_recommendation: '',
    },
    candidates,
    sections,
    questions,
    data_quality,
  };
}
