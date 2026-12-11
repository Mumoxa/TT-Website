/* Candidate overview: one person across every assessment they have taken.
   Pure logic; the route (admin/people in functions/api/assessment/[[path]].js) reads the rows and works out each
   row's person key on the server.

   Who is one person: the same South African ID number (decrypted on the server, never returned; the key sent to
   the browser is a keyed hash of it). Older rows without a stored ID fall back to the same email address.
   The per-assessment identity hash cannot be used for this: it is deliberately different for every assessment.

   Scores of different assessments are not equated. Each assessment's own ranking is the fair comparison; the
   average of a person's best scores is shown as a summary, labelled as such. */

export const OVERVIEW_VERSION = 'candidate-overview-v1';
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const safeParse = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };
const round1 = (n) => Math.round(n * 10) / 10;

/* Best attempt first: overall, then practical, then knowledge, then the earlier start. */
export function betterAttempt(a, b) {
  return (num(b.overall_score) - num(a.overall_score))
    || (num(b.reconciliation_score) - num(a.reconciliation_score))
    || (num(b.knowledge_score) - num(a.knowledge_score))
    || (Number(a.started_at_ms) - Number(b.started_at_ms));
}

/**
 * rows: one per attempt, each with person_key, key_basis ('id' | 'email'), the attempt, candidate, definition,
 * result (null when not graded) and decision columns.
 */
export function buildOverview(rows, { generatedAt = new Date().toISOString() } = {}) {
  const people = new Map();
  const definitions = new Map();
  for (const r of rows) {
    if (!definitions.has(r.definition_id)) definitions.set(r.definition_id, { definition_id: r.definition_id, slug: r.slug, title: r.title, client_name: r.client_name });
    if (!people.has(r.person_key)) people.set(r.person_key, { person_id: r.person_key, key_basis: r.key_basis, rows: [] });
    const p = people.get(r.person_key);
    if (r.key_basis === 'id') p.key_basis = 'id';
    p.rows.push(r);
  }

  // Per assessment: each person's best scored attempt, ranked (equal scores share a rank).
  const bestByDef = new Map();
  for (const p of people.values()) {
    const byDef = new Map();
    for (const r of p.rows) {
      if (num(r.overall_score) === null) continue;
      const current = byDef.get(r.definition_id);
      if (!current || betterAttempt(r, current) < 0) byDef.set(r.definition_id, r);
    }
    for (const [def, r] of byDef) {
      if (!bestByDef.has(def)) bestByDef.set(def, []);
      bestByDef.get(def).push({ person_id: p.person_id, row: r });
    }
  }
  const rankOf = new Map(); // `${def}|${person}` -> {rank, of}
  for (const [def, list] of bestByDef) {
    list.sort((x, y) => betterAttempt(x.row, y.row));
    let rank = 0;
    list.forEach((entry, i) => {
      const prev = list[i - 1];
      const tied = prev && num(prev.row.overall_score) === num(entry.row.overall_score)
        && num(prev.row.reconciliation_score) === num(entry.row.reconciliation_score)
        && num(prev.row.knowledge_score) === num(entry.row.knowledge_score);
      if (!tied) rank = i + 1;
      rankOf.set(`${def}|${entry.person_id}`, { rank, of: list.length });
    });
  }

  const attemptView = (r) => ({
    attempt_id: r.attempt_id, status: r.status, attempt_number: Number(r.attempt_number || 1), form_label: r.form_label || null,
    started_at_ms: Number(r.started_at_ms), closed_at_ms: num(r.closed_at_ms),
    overall: num(r.overall_score), knowledge: num(r.knowledge_score), practical: num(r.reconciliation_score),
    critical_flags: safeParse(r.critical_flags_json, []),
    decision: r.decision ? { decision: r.decision, reason: r.decision_reason, decided_by: r.decided_by, created_at: r.decision_at } : null,
  });

  const out = [...people.values()].map((p) => {
    const latest = [...p.rows].sort((a, b) => Number(b.started_at_ms) - Number(a.started_at_ms))[0];
    const defs = new Map();
    for (const r of p.rows) {
      if (!defs.has(r.definition_id)) defs.set(r.definition_id, []);
      defs.get(r.definition_id).push(r);
    }
    const assessments = [...defs.entries()].map(([def, list]) => {
      const meta = definitions.get(def);
      const scored = list.filter((r) => num(r.overall_score) !== null).sort(betterAttempt);
      const best = scored[0] || null;
      const rank = best ? rankOf.get(`${def}|${p.person_id}`) : null;
      return {
        ...meta,
        best: best ? attemptView(best) : null,
        rank: rank?.rank ?? null, of: rank?.of ?? null,
        attempts: list.sort((a, b) => Number(a.started_at_ms) - Number(b.started_at_ms)).map(attemptView),
      };
    }).sort((a, b) => (b.best?.overall ?? -1) - (a.best?.overall ?? -1) || a.title.localeCompare(b.title));
    const bests = assessments.filter((a) => a.best).map((a) => a.best.overall);
    const emails = [...new Set(p.rows.map((r) => String(r.email || '').toLowerCase()).filter(Boolean))];
    return {
      person_id: p.person_id,
      matched_by: p.key_basis === 'id' ? 'id_number' : 'email',
      name: `${latest.first_name || ''} ${latest.surname || ''}`.trim(),
      email: latest.email || '',
      other_emails: emails.filter((e) => e !== String(latest.email || '').toLowerCase()),
      latest_activity_ms: Number(latest.started_at_ms),
      assessments_taken: assessments.length,
      assessments_scored: bests.length,
      attempts_total: p.rows.length,
      average_best: bests.length ? round1(bests.reduce((s, v) => s + v, 0) / bests.length) : null,
      best_single: bests.length ? Math.max(...bests) : null,
      top_placings: assessments.filter((a) => a.rank === 1).length,
      assessments,
    };
  });

  // Default order: most assessments scored, then the average of best scores, then the latest activity.
  out.sort((a, b) => (b.assessments_scored - a.assessments_scored) || ((b.average_best ?? -1) - (a.average_best ?? -1)) || (b.latest_activity_ms - a.latest_activity_ms));

  const leaders = [...bestByDef.entries()].map(([def, list]) => {
    const top = list[0];
    const person = out.find((p) => p.person_id === top.person_id);
    return { ...definitions.get(def), scored_people: list.length, top: { person_id: top.person_id, name: person?.name || '', overall: num(top.row.overall_score) },
      tied_at_top: list.filter((e) => rankOf.get(`${def}|${e.person_id}`)?.rank === 1).length };
  }).sort((a, b) => a.title.localeCompare(b.title));

  return {
    overview_version: OVERVIEW_VERSION,
    generated_at: generatedAt,
    totals: {
      people: out.length,
      multi_assessment_people: out.filter((p) => p.assessments_scored >= 2).length,
      attempts: rows.length,
      matched_by_email: out.filter((p) => p.matched_by === 'email').length,
    },
    assessments: leaders,
    people: out,
  };
}
