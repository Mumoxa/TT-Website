/* Comparative report builder — admin portal for the client comparative assessment report.
 *
 * Content first: this screen assembles the report's content per candidate, per section and per
 * question from stored assessment results, and leaves the recruiter the judgement parts (executive
 * recommendation, CV profile summaries, recommendations, interview focus). Layout and the client
 * PDF are a later step; here you review the content and export it as JSON, CSV or Markdown.
 *
 * Recruiter inputs live in page state only. No browser storage is used: candidate personal data
 * must not persist on a shared machine without a retention rule. Export the JSON to keep them.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { toCSV, toJSON, toMarkdown } from './comparative-export.js';
import { formatDuration } from '../../functions/lib/speed-accuracy.js';

const RECOMMENDATION_OPTIONS = ['Interview', 'Interview with verification', 'Reserve', 'Do not prioritise', 'Withdrawn', 'Not set'];

const api = async (path) => {
  const response = await fetch('/api/assessment/admin/' + path, { credentials: 'same-origin', cache: 'no-store' });
  const data = await response.json().catch(() => ({ ok: false, message: 'Unexpected server response.' }));
  if (!response.ok || data.ok === false) throw new Error(data.message || 'Request failed.');
  return data;
};

const fileSafe = (value) => String(value || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60);
const download = (filename, content, type) => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

const ResultPill = ({ result }) => <span className={'tta-comp-result is-' + result}>{result.replace('_', ' ')}</span>;

function LineDetail({ entry }) {
  if (!entry.line_detail) return null;
  return <details className="tta-comp-lines">
    <summary>Line detail — recorded code <strong>{entry.line_code}</strong> → expected <strong>{entry.expected_code}</strong></summary>
    <table className="tta-admin-table tta-comp-linetable">
      <thead><tr><th>Entry</th><th>Given</th><th>Expected</th><th></th></tr></thead>
      <tbody>{entry.line_detail.map((line) => <tr key={line.id}>
        <td>{line.doc || line.ref || line.id}</td>
        <td>{line.given ?? 'Not answered'}</td>
        <td>{line.expected ?? '—'}</td>
        <td>{line.ok ? '✓' : '✗'}</td>
      </tr>)}</tbody>
    </table>
    <ul className="tta-comp-legend">
      {(entry.line_legend || []).map((l) => <li key={l.code}><code>{l.code}</code> = {l.text}</li>)}
      <li><code>-</code> = not answered</li>
    </ul>
  </details>;
}

export function ComparativeReport({ definitions }) {
  const [definitionId, setDefinitionId] = useState(definitions?.[0]?.id || '');
  const [limit, setLimit] = useState(10);
  const [report, setReport] = useState(null);
  const [pool, setPool] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [spotlight, setSpotlight] = useState(0);
  const [manualIds, setManualIds] = useState([]);
  const [message, setMessage] = useState('');

  const publishedDefs = useMemo(() => (definitions || []).filter((d) => d.status === 'published'), [definitions]);

  useEffect(() => {
    if (!definitionId && (definitions || []).length) setDefinitionId(definitions[0].id);
  }, [definitions, definitionId]);
  // Switching assessment invalidates the current report so stale content is never mistaken for the new one.
  useEffect(() => { setReport(null); setPool([]); setManualIds([]); setError(''); setMessage(''); }, [definitionId]);

  async function build(attemptIds) {
    if (!definitionId || loading) return;
    setLoading(true); setError(''); setMessage('');
    try {
      const query = attemptIds && attemptIds.length ? `?attempts=${encodeURIComponent(attemptIds.join(','))}` : `?limit=${limit}`;
      const data = await api(`comparison/${encodeURIComponent(definitionId)}${query}`);
      setReport(data.report);
      setPool(data.pool || []);
      setSpotlight(0);
      setMessage(attemptIds && attemptIds.length ? 'Manual selection built.' : 'Report built from the highest stored result per person.');
    } catch (e) {
      setError(e.message); setReport(null);
    } finally { setLoading(false); }
  }

  const toggleManual = (id) => setManualIds((ids) => ids.includes(id) ? ids.filter((x) => x !== id) : (ids.length >= 12 ? ids : [...ids, id]));
  const moveManual = (index, direction) => setManualIds((ids) => {
    const next = [...ids]; const target = index + direction;
    if (target < 0 || target >= next.length) return ids;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  const patchReport = (fn) => setReport((current) => { if (!current) return current; const next = structuredClone(current); fn(next); return next; });
  const patchCandidate = (attemptId, fn) => patchReport((r) => { const c = r.candidates.find((x) => x.attempt_id === attemptId); if (c) fn(c); });

  const selectedDef = publishedDefs.find((d) => d.id === definitionId) || (definitions || []).find((d) => d.id === definitionId);
  const stamp = new Date().toISOString().slice(0, 10);
  const baseName = selectedDef ? fileSafe(selectedDef.slug || selectedDef.title) : 'comparative-report';

  return <section className="tta-admin-panel tta-comp" aria-labelledby="tta-comp-heading">
    <h2 id="tta-comp-heading">Comparative report builder</h2>
    <p className="tta-admin-muted">Assembles the client comparative report content from stored results: per candidate, per section, per question. Layout and the client PDF are a later step. Building the report records one audit event (<code>assessment.comparison_viewed</code>). Recruiter inputs stay on this page; export the JSON to keep them.</p>

    <div className="tta-comp-controls">
      <label>Assessment
        <select value={definitionId} onChange={(e) => setDefinitionId(e.target.value)}>
          {(definitions || []).map((d) => <option key={d.id} value={d.id}>{d.client_name} — {d.title}{d.status !== 'published' ? ` (${d.status})` : ''}</option>)}
        </select>
      </label>
      <label>Shortlist size
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} disabled={manualIds.length > 0}>
          {[5, 10, 12].map((n) => <option key={n} value={n}>Top {n}</option>)}
        </select>
      </label>
      <button type="button" className="tta-admin-outline" onClick={() => void build()} disabled={loading || !definitionId}>{loading ? 'Building…' : 'Build report'}</button>
    </div>

    <fieldset className="tta-comp-manual">
      <legend>Manual selection (optional)</legend>
      <p className="tta-admin-muted">Pick any finished attempts from the pool (at most 12) and set their order. Scores are never reordered for you.</p>
      {pool.length === 0 ? <p className="tta-admin-muted">Build the report once to load the pool of finished attempts.</p> : <>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table tta-comp-pool">
          <thead><tr><th>Select</th><th>Candidate</th><th>Age</th><th>Attempt</th><th>Form</th><th>Overall</th><th>Earliest start</th></tr></thead>
          <tbody>{pool.map((p) => <tr key={p.id}>
            <td><input type="checkbox" checked={manualIds.includes(p.id)} onChange={() => toggleManual(p.id)} disabled={!manualIds.includes(p.id) && manualIds.length >= 12} aria-label={`Include ${p.name}`} /></td>
            <td><strong>{p.name}</strong></td>
            <td>{p.age ?? '—'}</td>
            <td>{p.attempt_number}</td>
            <td>{p.form_label || '—'}</td>
            <td>{p.overall_score ?? '—'}</td>
            <td>{p.earliest_start_date || '—'}</td>
          </tr>)}</tbody>
        </table></div>
        {manualIds.length > 0 && <div className="tta-comp-order">
          <ol>{manualIds.map((id, index) => {
            const p = pool.find((x) => x.id === id);
            return <li key={id}><span>{p?.name || id}</span>
              <button type="button" onClick={() => moveManual(index, -1)} aria-label="Move up">↑</button>
              <button type="button" onClick={() => moveManual(index, 1)} aria-label="Move down">↓</button>
              <button type="button" onClick={() => toggleManual(id)} aria-label="Remove">×</button>
            </li>;
          })}</ol>
          <div className="tta-comp-controls">
            <button type="button" onClick={() => void build(manualIds)} disabled={loading}>Build manual report ({manualIds.length})</button>
            <button type="button" className="tta-admin-outline" onClick={() => setManualIds([])}>Clear selection</button>
          </div>
        </div>}
      </>}
    </fieldset>

    {error && <p className="tta-admin-error" role="alert">{error}</p>}
    {message && <p role="status" className="tta-admin-success">{message}</p>}
    {loading && <p className="tta-admin-muted">Building report from stored results…</p>}

    {report && report.candidates.length === 0 && <p className="tta-admin-muted">No finished attempts with a stored result exist yet for this assessment. Invite candidates and wait for submissions; timed-out attempts are graded automatically.</p>}

    {report && report.candidates.length > 0 && <>
      {/* ---- Cover & executive input ---- */}
      <section aria-labelledby="tta-comp-cover">
        <h3 id="tta-comp-cover">01 Cover and recommendation</h3>
        <p className="tta-admin-muted">{report.cover.confidential_label} · {report.assessment.client_name} · {report.assessment.title}</p>
        <div className="tta-admin-form tta-comp-form">
          <label>Report date (shown on the cover)<input type="date" value={report.recruiter.report_date} onChange={(e) => patchReport((r) => { r.recruiter.report_date = e.target.value; r.cover.report_date = e.target.value || null; })} /></label>
          <label>Role label for the cover<input value={report.recruiter.role_label} placeholder={report.assessment.title || 'e.g. Accounts Receivable Clerk'} onChange={(e) => patchReport((r) => { r.recruiter.role_label = e.target.value; })} /></label>
          <label>Executive recommendation<textarea rows={4} value={report.recruiter.executive_recommendation} onChange={(e) => patchReport((r) => { r.recruiter.executive_recommendation = e.target.value; })} placeholder="Who should advance and why. Grounded in the evidence below; scores are recorded as published." /></label>
        </div>
      </section>

      {/* ---- Recommended shortlist ---- */}
      <section aria-labelledby="tta-comp-shortlist">
        <h3 id="tta-comp-shortlist">02 Recommended shortlist</h3>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table">
          <thead><tr><th>Rank</th><th>Candidate</th><th>Age</th><th>Overall</th><th>Knowledge / practical</th><th>Availability</th><th>Own transport</th></tr></thead>
          <tbody>{[...report.candidates].sort((a, b) => a.rank - b.rank).map((c) => <tr key={c.attempt_id}>
            <td>{c.rank}</td>
            <td><strong>{c.name}</strong></td>
            <td>{c.age ?? '—'}</td>
            <td>{c.scores.overall}/100</td>
            <td>{c.scores.knowledge}/40 | {c.scores.practical}/60</td>
            <td>{c.screening.earliest_start_date || 'Not recorded'}</td>
            <td>{c.screening.own_transport || 'Not recorded'}</td>
          </tr>)}</tbody>
        </table></div>
      </section>

      {/* ---- Candidate profiles ---- */}
      <section aria-labelledby="tta-comp-profiles">
        <h3 id="tta-comp-profiles">03 Candidate profiles</h3>
        <p className="tta-admin-muted">Career history and systems are not in the database — type the CV summary. Screening facts come from the database. Age is derived from the encrypted ID number at the report date ({report.recruiter.report_date || report.generated_at?.slice(0, 10)}); the birth date and ID number never leave the server, and age is not used in selection.</p>
        {report.candidates.map((c) => <fieldset key={c.attempt_id} className="tta-comp-candidate">
          <legend>{c.rank}. {c.name} — {c.scores.overall}/100{c.age !== null && c.age !== undefined ? ` · age ${c.age}` : ''}</legend>
          <div className="tta-admin-form tta-comp-form">
            <label>CV profile summary<textarea rows={4} value={c.recruiter.cv_summary} onChange={(e) => patchCandidate(c.attempt_id, (x) => { x.recruiter.cv_summary = e.target.value; })} placeholder="Residence, career history, systems, experience — from the CV." /></label>
            <label>Location as stated by the candidate<input value={c.recruiter.location} onChange={(e) => patchCandidate(c.attempt_id, (x) => { x.recruiter.location = e.target.value; })} placeholder="e.g. Kraaifontein" /></label>
          </div>
          <dl className="tta-admin-score-breakdown tta-comp-facts">
            <div><dt>Age{c.age_as_of ? ` (as of ${c.age_as_of})` : ''}</dt><dd>{c.age ?? 'Not available'}</dd></div>
            <div><dt>Earliest start</dt><dd>{c.screening.earliest_start_date || 'Not recorded'}</dd></div>
            <div><dt>First day confirmed</dt><dd>{c.screening.first_day_confirmed ? 'Yes' : 'No / not recorded'}</dd></div>
            <div><dt>Travel mode</dt><dd>{c.screening.travel_mode || 'Not recorded'}</dd></div>
            <div><dt>Own transport</dt><dd>{c.screening.own_transport || 'Not recorded'}</dd></div>
            {c.screening.travel_description && <div><dt>Route</dt><dd>{c.screening.travel_description}</dd></div>}
          </dl>
        </fieldset>)}
      </section>

      {/* ---- Performance dashboard ---- */}
      <section aria-labelledby="tta-comp-dashboard">
        <h3 id="tta-comp-dashboard">04 Performance dashboard</h3>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table">
          <thead><tr><th>Competency</th>{report.candidates.map((c) => <th key={c.attempt_id}>{c.name}</th>)}</tr></thead>
          <tbody>
            <tr><td><strong>Overall (100)</strong></td>{report.candidates.map((c) => <td key={c.attempt_id}><strong>{c.scores.overall}</strong></td>)}</tr>
            <tr><td>Knowledge (40)</td>{report.candidates.map((c) => <td key={c.attempt_id}>{c.scores.knowledge}</td>)}</tr>
            <tr><td>Practical work (60)</td>{report.candidates.map((c) => <td key={c.attempt_id}>{c.scores.practical}</td>)}</tr>
            {report.sections.map((section) => <tr key={section.position}>
              <td>{section.title}</td>
              {section.candidates.map((row) => <td key={row.attempt_id}>{row.earned}/{row.max} ({row.percent}%)</td>)}
            </tr>)}
          </tbody>
        </table></div>
      </section>

      {/* ---- Completion and controls ---- */}
      <section aria-labelledby="tta-comp-completion">
        <h3 id="tta-comp-completion">05 Completion and controls</h3>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table">
          <thead><tr><th>Candidate</th><th>Fully correct</th><th>Time used</th><th>Profile</th><th>Control review</th></tr></thead>
          <tbody>{report.candidates.map((c) => <tr key={c.attempt_id}>
            <td><strong>{c.name}</strong></td>
            <td>{c.derived.items_correct}/{c.derived.items_total}</td>
            <td>{formatDuration(c.time.time_used_seconds)} of {formatDuration(c.time.time_limit_seconds)}{c.time.time_used_percent === null ? '' : ` (${c.time.time_used_percent}%)`}</td>
            <td>{c.speed_accuracy?.profile?.label || '—'}</td>
            <td>{(c.scores.critical_flags || []).length ? c.scores.critical_flags.join('; ') : 'No recorded flag'}</td>
          </tr>)}</tbody>
        </table></div>
        <h4>Speed and accuracy</h4>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table">
          <thead><tr><th>Candidate</th><th>Accuracy on answered work</th><th>Answered</th><th>Time used</th><th>Per answered activity</th></tr></thead>
          <tbody>{report.candidates.map((c) => <tr key={c.attempt_id}>
            <td><strong>{c.name}</strong></td>
            <td>{c.speed_accuracy ? (c.speed_accuracy.accuracy_percent === null ? 'No answered work' : `${c.speed_accuracy.accuracy_percent}%`) : '—'}</td>
            <td>{c.speed_accuracy ? `${c.speed_accuracy.answered}/${c.speed_accuracy.total} (${c.speed_accuracy.completion_percent}%)` : '—'}</td>
            <td>{c.speed_accuracy ? formatDuration(c.speed_accuracy.time_used_seconds) : '—'}</td>
            <td>{c.speed_accuracy?.seconds_per_answer === null || !c.speed_accuracy ? '—' : formatDuration(c.speed_accuracy.seconds_per_answer)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>

      {/* ---- Competency spotlight ---- */}
      <section aria-labelledby="tta-comp-spotlight">
        <h3 id="tta-comp-spotlight">06 Competency spotlight</h3>
        <label>Section under the spotlight
          <select value={spotlight} onChange={(e) => setSpotlight(Number(e.target.value))}>
            {report.sections.map((s, index) => <option key={s.position} value={index}>{s.title}</option>)}
          </select>
        </label>
        {report.sections[spotlight] && <>
          <div className="tta-admin-table-scroll"><table className="tta-admin-table">
            <thead><tr><th>Candidate</th><th>Earned</th><th>%</th></tr></thead>
            <tbody>{report.sections[spotlight].candidates.map((row) => <tr key={row.attempt_id}><td><strong>{row.name}</strong></td><td>{row.earned}/{row.max}</td><td>{row.percent}%</td></tr>)}</tbody>
          </table></div>
          <div className="tta-admin-table-scroll"><table className="tta-admin-table">
            <thead><tr><th>Item</th><th>Points</th><th>Correct</th>{report.candidates.map((c) => <th key={c.attempt_id}>{c.name}</th>)}</tr></thead>
            <tbody>{report.questions.filter((q) => q.section === report.sections[spotlight].title).map((q) => <tr key={q.position}>
              <td>{q.position}. {q.task_prompt}</td>
              <td>{q.points}</td>
              <td>{q.correct_count}/{q.candidates.length}</td>
              {q.candidates.map((c) => <td key={c.attempt_id}><ResultPill result={c.result} /></td>)}
            </tr>)}</tbody>
          </table></div>
        </>}
      </section>

      {/* ---- Interview priorities ---- */}
      <section aria-labelledby="tta-comp-priorities">
        <h3 id="tta-comp-priorities">07 Interview priorities</h3>
        {report.candidates.map((c) => <fieldset key={c.attempt_id} className="tta-comp-candidate">
          <legend>{c.name} <span className="tta-admin-muted">— strengths: {c.derived.distinctive_strengths.length ? 'questions ' + c.derived.distinctive_strengths.join(', ') : 'none distinctive'} · gaps: {c.derived.notable_gaps.length ? 'questions ' + c.derived.notable_gaps.join(', ') : 'none notable'}</span></legend>
          <div className="tta-admin-form tta-comp-form">
            <label>Recommendation
              <select value={c.recruiter.recommendation} onChange={(e) => patchCandidate(c.attempt_id, (x) => { x.recruiter.recommendation = e.target.value; })}>
                {RECOMMENDATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            {c.recruiter.recommendation === 'Withdrawn' && <label>Withdrawal reason<input value={c.recruiter.withdrawal_reason} onChange={(e) => patchCandidate(c.attempt_id, (x) => { x.recruiter.withdrawal_reason = e.target.value; })} placeholder="e.g. Client's offices too far from the candidate's residence" /></label>}
            <label>Interview focus<textarea rows={2} value={c.recruiter.interview_focus} onChange={(e) => patchCandidate(c.attempt_id, (x) => { x.recruiter.interview_focus = e.target.value; })} placeholder="What the interview must verify, given this result." /></label>
          </div>
        </fieldset>)}
      </section>

      {/* ---- Full comparison & selection method ---- */}
      <section aria-labelledby="tta-comp-full">
        <h3 id="tta-comp-full">08 Full comparison and selection method</h3>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table">
          <thead><tr><th>Rank</th><th>Candidate</th><th>Age</th><th>Overall</th><th>Knowledge</th><th>Practical</th><th>Recommendation</th></tr></thead>
          <tbody>{[...report.candidates].sort((a, b) => a.rank - b.rank).map((c) => <tr key={c.attempt_id}>
            <td>{c.rank}</td><td><strong>{c.name}</strong></td><td>{c.age ?? '—'}</td><td>{c.scores.overall}</td><td>{c.scores.knowledge}/40</td><td>{c.scores.practical}/60</td><td>{c.recruiter.recommendation}</td>
          </tr>)}</tbody>
        </table></div>
        <dl className="tta-admin-score-breakdown tta-comp-facts">
          <div><dt>Source</dt><dd>{report.selection.source}</dd></div>
          <div><dt>Method</dt><dd>{report.selection.method === 'manual' ? 'Manual selection by the recruiter' : `Highest stored result per person, top ${report.selection.limit}`}</dd></div>
          <div><dt>Pool</dt><dd>{report.selection.pool_size} finished attempts · {report.selection.unique_people} unique people · {report.selection.shown} shown</dd></div>
          <div><dt>Ordering</dt><dd>{report.selection.ordering}</dd></div>
          {report.selection.outside.length > 0 && <div><dt>Just outside</dt><dd>{report.selection.outside.map((o) => `${o.name} (${o.overall_score}/100)`).join('; ')}</dd></div>}
        </dl>
      </section>

      {/* ---- Assessment confidence ---- */}
      <section aria-labelledby="tta-comp-confidence">
        <h3 id="tta-comp-confidence">09 Assessment confidence</h3>
        <div className="tta-admin-table-scroll"><table className="tta-admin-table">
          <thead><tr><th>Candidate</th><th>Recorded session evidence</th></tr></thead>
          <tbody>{report.candidates.map((c) => <tr key={c.attempt_id}>
            <td><strong>{c.name}</strong></td>
            <td>{!c.integrity_recorded || !c.integrity
              ? 'Not recorded — absence of a record is not evidence of no interruptions.'
              : `${c.integrity.leaves} departure(s); ${formatDuration(c.integrity.away_seconds)} away in total; longest ${formatDuration(c.integrity.longest_away_seconds)}; pastes from outside ${c.integrity.outside_pastes}; copy attempts blocked ${c.integrity.copy_blocked}.`}</td>
          </tr>)}</tbody>
        </table></div>
        <p className="tta-admin-muted">Recorded interruptions do not establish the reason for leaving the screen, the use of outside resources or misconduct. This is a short technical screen, not a validated psychometric instrument, and no inference about honesty, personality or motivation is made.</p>
      </section>

      {/* ---- Data quality ---- */}
      <section aria-labelledby="tta-comp-quality">
        <h3 id="tta-comp-quality">10 Data quality</h3>
        {report.data_quality.length === 0 ? <p className="tta-admin-muted">No automatic notes.</p> : <ul>
          {report.data_quality.map((note, index) => <li key={index}><strong>{note.code}</strong>: {note.message}</li>)}
        </ul>}
      </section>

      {/* ---- Question review ---- */}
      <section aria-labelledby="tta-comp-questions">
        <h3 id="tta-comp-questions">11 Question review</h3>
        <p className="tta-admin-muted">Items are aligned by position across parallel forms. Each candidate sees their own form's prompt and expected answer. Monetary values are retained.</p>
        {report.questions.map((q) => <details key={q.position} className="tta-comp-question" open={q.position <= 3}>
          <summary><strong>{String(q.position).padStart(2, '0')}.</strong> {q.task_prompt} <span className="tta-admin-muted">({q.section} · {q.category} · {q.points} pt{q.points === 1 ? '' : 's'} · {q.correct_count}/{q.candidates.length} correct{q.wording_differs ? ' · forms differ in wording' : ''})</span></summary>
          <div className="tta-admin-table-scroll"><table className="tta-admin-table">
            <thead><tr><th>Candidate</th><th>Recorded answer</th><th>Expected answer</th><th>Result</th><th>Awarded</th></tr></thead>
            <tbody>{q.candidates.map((c) => <tr key={c.attempt_id}>
              <td><strong>{c.name}</strong>{c.form_label ? <small>Form {c.form_label}</small> : null}</td>
              <td>{c.recorded_answer ?? <em>Not answered</em>}</td>
              <td>{c.expected_answer}</td>
              <td><ResultPill result={c.result} /><LineDetail entry={c} /></td>
              <td>{c.awarded}/{c.points}</td>
            </tr>)}</tbody>
          </table></div>
        </details>)}
      </section>

      {/* ---- Exports ---- */}
      <section aria-labelledby="tta-comp-exports">
        <h3 id="tta-comp-exports">12 Export</h3>
        <p className="tta-admin-muted">JSON is the full content model plus your recruiter inputs (versioned). CSV is one row per candidate × question for spreadsheets. Markdown carries every section above, ready for a designer or document tool.</p>
        <div className="tta-comp-controls">
          <button type="button" onClick={() => download(`${baseName}-${stamp}.json`, toJSON(report), 'application/json')}>Export JSON</button>
          <button type="button" onClick={() => download(`${baseName}-${stamp}.csv`, toCSV(report), 'text/csv')}>Export CSV</button>
          <button type="button" onClick={() => download(`${baseName}-${stamp}.md`, toMarkdown(report), 'text/markdown')}>Export Markdown</button>
          <button type="button" className="tta-admin-outline" onClick={() => window.print()}>Print view</button>
        </div>
      </section>
    </>}
  </section>;
}
