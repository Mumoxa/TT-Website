/* Comparative report exporters. Pure functions: model in, string out. No DOM, no network.
 *
 * The on-screen review keeps recruiter inputs on the page; these exporters are how that work leaves
 * the page. Nothing here reads or writes storage.
 */

export const REPORT_VERSION = 1;

const esc = (value) => (value === null || value === undefined ? '' : String(value));
const csvCell = (value) => {
  const text = esc(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const row = (cells) => cells.map(csvCell).join(',');

const fmtTime = (seconds) => {
  if (!Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/* ---- JSON: the full content model plus recruiter inputs, versioned. */
export function toJSON(model) {
  return JSON.stringify({ ...model, report_version: REPORT_VERSION }, null, 2);
}

/* ---- CSV: long format, one row per candidate x question, for spreadsheets and analysis. */
export function toCSV(model) {
  const header = ['rank', 'candidate', 'age', 'attempt_id', 'form_label', 'version_label', 'overall_score', 'knowledge_score', 'practical_score',
    'question_position', 'question_section', 'category', 'type', 'points', 'recorded_answer', 'expected_answer', 'result', 'awarded', 'line_code', 'expected_code'];
  const lines = [row(header)];
  for (const candidate of model.candidates || []) {
    for (const question of model.questions || []) {
      const entry = (question.candidates || []).find((c) => c.attempt_id === candidate.attempt_id);
      if (!entry) continue;
      lines.push(row([
        candidate.rank, candidate.name, candidate.age ?? '', candidate.attempt_id, candidate.form_label, candidate.version_label,
        candidate.scores.overall, candidate.scores.knowledge, candidate.scores.practical,
        question.position, question.section, question.category, question.type, question.points,
        entry.recorded_answer, entry.expected_answer, entry.result, entry.awarded,
        entry.line_code || '', entry.expected_code || '',
      ]));
    }
  }
  return lines.join('\r\n') + '\r\n';
}

/* ---- Markdown: every report section, in order, ready to hand to a designer or document tool. */
const mdEscape = (value) => esc(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const mdTable = (headers, rows) => [
  `| ${headers.join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((cells) => `| ${cells.map(mdEscape).join(' | ')} |`),
].join('\n');

export function toMarkdown(model) {
  const out = [];
  const r = model.recruiter || {};
  const date = r.report_date || 'Recruiter to set the report date';
  const role = r.role_label || model.assessment?.title || 'Role not set';
  out.push('# Comparative assessment — ' + role);
  out.push('');
  out.push(`${model.cover?.confidential_label || 'CONFIDENTIAL / CLIENT ASSESSMENT'} · ${esc(model.assessment?.client_name || 'Client')} · ${esc(date)}`);
  if ((model.candidates || []).some((c) => c.age !== null && c.age !== undefined)) {
    out.push('Ages are derived from the encrypted ID number at the report date; the birth date and ID number are never shown, and age is not used in selection.');
  }
  out.push('');

  out.push('## 01 Executive recommendation');
  out.push(r.executive_recommendation ? r.executive_recommendation : '_Recruiter to write the executive recommendation._');
  out.push('');

  out.push('## 02 Recommended shortlist');
  out.push(mdTable(
    ['Rank', 'Candidate', 'Age', 'Overall', 'Knowledge / practical', 'Availability'],
    [...(model.candidates || [])].sort((a, b) => (a.rank || 0) - (b.rank || 0)).map((c) => [
      c.rank, `${c.name}`, c.age ?? '—', `${c.scores.overall}/100`,
      `${c.scores.knowledge}/40 | ${c.scores.practical}/60`,
      c.screening?.earliest_start_date || 'Not recorded',
    ]),
  ));
  out.push('');

  out.push('## 03 Candidate profiles');
  for (const c of model.candidates || []) {
    out.push(`### ${c.rank}. ${c.name} — ${c.scores.overall}/100`);
    out.push(c.recruiter?.cv_summary ? c.recruiter.cv_summary : '_CV profile summary to be typed by the recruiter._');
    out.push(`Age: ${c.age ?? 'Not available'}${c.age_as_of ? ` (as of ${c.age_as_of})` : ''}. Location: ${c.recruiter?.location || 'Not recorded'}. Earliest start: ${c.screening?.earliest_start_date || 'Not recorded'}. Own transport: ${c.screening?.own_transport || 'Not recorded'}.`);
    out.push('');
  }

  out.push('## 04 Performance dashboard');
  out.push(mdTable(
    ['Section', ...model.candidates.map((c) => c.name)],
    (model.sections || []).map((section) => [
      section.title,
      ...section.candidates.map((row) => `${row.earned}/${row.max} (${row.percent}%)`),
    ]),
  ));
  out.push('');
  out.push(`Overall: ${model.candidates.map((c) => `${c.name} ${c.scores.overall}/100 (knowledge ${c.scores.knowledge}/40, practical ${c.scores.practical}/60)`).join('; ')}`);
  out.push('');

  out.push('## 05 Completion and controls');
  out.push(mdTable(
    ['Candidate', 'Fully correct', 'Time used', 'Control review'],
    (model.candidates || []).map((c) => [
      c.name, `${c.derived.items_correct}/${c.derived.items_total}`,
      `${fmtTime(c.time.time_used_seconds)} of ${fmtTime(c.time.time_limit_seconds)}`,
      (c.scores.critical_flags || []).length ? c.scores.critical_flags.join('; ') : 'No recorded flag',
    ]),
  ));
  out.push('');

  out.push('## 06 Competency spotlight');
  out.push('_Choose the section to spotlight on screen; the full question review below carries the item-level evidence for every section._');
  for (const section of model.sections || []) {
    out.push(`### ${section.title} (${section.category_mix.join(' + ')})`);
    out.push(mdTable(['Candidate', 'Earned', '%'], section.candidates.map((row) => [row.name, `${row.earned}/${row.max}`, `${row.percent}%`])));
    out.push('');
  }

  out.push('## 07 Interview priorities');
  for (const c of model.candidates || []) {
    const strengths = (c.derived.distinctive_strengths || []).join(', ') || 'none distinctive';
    const gaps = (c.derived.notable_gaps || []).join(', ') || 'none notable';
    out.push(`### ${c.name} — ${c.recruiter?.recommendation || 'Not set'}`);
    out.push(`Distinctive strengths (questions ${strengths}); notable gaps (questions ${gaps}).`);
    out.push(`Interview focus: ${c.recruiter?.interview_focus || '_To be set by the recruiter._'}`);
    out.push('');
  }

  out.push('## 08 Full candidate comparison');
  out.push(mdTable(
    ['Rank', 'Candidate', 'Age', 'Overall', 'Knowledge', 'Practical', 'Recommendation'],
    [...(model.candidates || [])].sort((a, b) => (a.rank || 0) - (b.rank || 0)).map((c) => [
      c.rank, c.name, c.age ?? '—', c.scores.overall, `${c.scores.knowledge}/40`, `${c.scores.practical}/60`, c.recruiter?.recommendation || 'Not set',
    ]),
  ));
  out.push('');
  for (const c of model.candidates || []) {
    if (c.recruiter?.recommendation === 'Withdrawn' && c.recruiter?.withdrawal_reason) {
      out.push(`${c.name} withdrew: ${c.recruiter.withdrawal_reason}.`);
    }
  }
  out.push('');

  out.push('## 09 Selection method');
  const s = model.selection || {};
  out.push(`Source: ${esc(s.source || 'Talent Tree assessment database')}.`);
  out.push(`Method: ${s.method === 'manual' ? 'manual selection by the recruiter' : `highest stored result per person, top ${s.limit}`}. Pool: ${s.pool_size} finished attempts, ${s.unique_people} unique people, ${s.shown} shown. Order: ${esc(s.ordering || '')}.`);
  if ((s.outside || []).length) {
    out.push('Just outside the shortlist: ' + s.outside.map((o) => `${o.name} (${o.overall_score}/100)`).join('; ') + '.');
  }
  out.push('');

  out.push('## 10 Assessment confidence');
  out.push(mdTable(
    ['Candidate', 'Recorded session evidence'],
    (model.candidates || []).map((c) => {
      if (!c.integrity_recorded || !c.integrity) return [c.name, 'Not recorded — absence of a record is not evidence of no interruptions.'];
      const i = c.integrity;
      return [c.name, `${i.leaves} departure(s); ${fmtTime(i.away_seconds)} away in total; longest ${fmtTime(i.longest_away_seconds)}.`];
    }),
  ));
  out.push('');
  out.push('Recorded interruptions do not establish the reason for leaving the screen, the use of outside resources or misconduct. This is a short technical screen, not a validated psychometric instrument, and no inference about honesty, personality or motivation is made.');
  out.push('');

  out.push('## 11 Data quality');
  if (!(model.data_quality || []).length) out.push('No automatic notes.');
  for (const note of model.data_quality || []) out.push(`- **${note.code}**: ${note.message}`);
  out.push('');

  out.push('## 12 Question review');
  for (const q of model.questions || []) {
    out.push(`### ${String(q.position).padStart(2, '0')} | ${q.task_prompt}`);
    if (q.wording_differs) out.push('_Forms differ in wording for this item; each candidate sees their own form’s prompt._');
    out.push(mdTable(
      ['Candidate', 'Recorded answer', 'Expected answer', 'Result'],
      (q.candidates || []).map((c) => [c.name, c.recorded_answer ?? 'Not answered', c.expected_answer ?? '—', c.result + (c.line_code ? ` (${c.line_code} → ${c.expected_code})` : '')]),
    ));
    out.push('');
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
