import React, { useEffect, useMemo } from 'react';

/* Candidates: one person across every assessment they took, and who scored best across several.
   Server: GET /api/assessment/admin/people (functions/lib/candidate-overview.js). A person is matched by ID number
   on the server; the ID never reaches this page. State lives in the parent so it survives opening a report. */

const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const day = (ms) => (ms ? new Date(ms).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const STATUS = { completed: 'Completed', timed_out: 'Time limit', active: 'In progress', abandoned: 'Not submitted', void: 'Void' };
const DECISION = { advance: 'Advance', hold: 'Hold', not_advance: 'Do not advance' };
const PAGE = 50;

export const emptyOverviewState = { data: null, loading: false, error: '', personId: null, query: '', filter: 'all', sort: 'scored', shown: PAGE };

function Score({ value, max = 100 }) {
  if (value === null || value === undefined) return <span className="tta-muted">Not scored</span>;
  return <span className="tta-num"><strong>{value}</strong><span className="tta-muted">/{max}</span></span>;
}

function Rank({ rank, of }) {
  if (!rank) return null;
  return <span className={'tta-rank' + (rank === 1 ? ' is-first' : '')}>{ordinal(rank)} of {of}</span>;
}

function AssessmentChips({ person, short }) {
  return <ul className="tta-chips" aria-label="Best score in each assessment">
    {person.assessments.map((a) => <li key={a.definition_id} className={a.rank === 1 ? 'is-first' : ''}>
      <span className="tta-chip-name">{short ? a.title.replace(/\s+Assessment$/i, '') : a.title}</span>
      <span className="tta-num">{a.best ? a.best.overall : '—'}</span>
      {a.rank ? <span className="tta-chip-rank">{ordinal(a.rank)}/{a.of}</span> : <span className="tta-chip-rank">{a.attempts.some((x) => x.status === 'active') ? 'In progress' : 'No score'}</span>}
    </li>)}
  </ul>;
}

function PersonDetail({ person, onBack, onOpenReport, busy }) {
  useEffect(() => { window.scrollTo({ top: 0 }); }, [person.person_id]);
  return <section aria-labelledby="tta-person-name" className="tta-person">
    <button type="button" className="tta-btn tta-btn--quiet tta-back" onClick={onBack}>← All candidates</button>
    <header className="tta-person-head">
      <div>
        <h2 id="tta-person-name">{person.name}</h2>
        <p className="tta-muted">{person.email}{person.other_emails.length ? ` · also used ${person.other_emails.join(', ')}` : ''}</p>
        <p className="tta-muted tta-small">{person.matched_by === 'id_number' ? 'Attempts linked by ID number.' : 'Attempts linked by email address only (no ID number stored on these attempts).'}</p>
      </div>
    </header>
    <dl className="tta-stats">
      <div><dt>Assessments taken</dt><dd>{person.assessments_taken}</dd></div>
      <div><dt>Scored</dt><dd>{person.assessments_scored}</dd></div>
      <div><dt>Average of best scores</dt><dd>{person.average_best ?? '—'}</dd></div>
      <div><dt>Best single score</dt><dd>{person.best_single ?? '—'}</dd></div>
      <div><dt>First places</dt><dd>{person.top_placings}</dd></div>
    </dl>
    {person.assessments_scored > 1 && <p className="tta-note">The average mixes different assessments, which are not scored on the same scale. The rank in each assessment is the fairer comparison.</p>}
    <div className="tta-stack">
      {person.assessments.map((a) => <article key={a.definition_id} className="tta-card" aria-labelledby={'tta-a-' + a.definition_id}>
        <div className="tta-card-head">
          <div>
            <h3 id={'tta-a-' + a.definition_id}>{a.title}</h3>
            <p className="tta-muted tta-small">{a.client_name}</p>
          </div>
          <div className="tta-card-score">
            {a.best ? <>
              <span className="tta-big tta-num">{a.best.overall}</span>
              <span className="tta-muted tta-small">Knowledge {a.best.knowledge}/40 · Practical {a.best.practical}/60</span>
              <Rank rank={a.rank} of={a.of} />
            </> : <span className="tta-muted">No score yet</span>}
          </div>
        </div>
        <div className="tta-table-wrap"><table className="tta-table tta-table--compact">
          <caption className="tta-sr">Attempts at {a.title}</caption>
          <thead><tr><th scope="col">Attempt</th><th scope="col">Date</th><th scope="col">Status</th><th scope="col" className="is-num">Score</th><th scope="col">Decision</th><th scope="col"><span className="tta-sr">Report</span></th></tr></thead>
          <tbody>{a.attempts.map((x) => <tr key={x.attempt_id} className={a.best?.attempt_id === x.attempt_id && a.attempts.length > 1 ? 'is-best' : ''}>
            <td data-label="Attempt">{x.attempt_number}{x.form_label ? ` · Form ${x.form_label}` : ''}{a.best?.attempt_id === x.attempt_id && a.attempts.length > 1 ? <span className="tta-tag">Best</span> : null}</td>
            <td data-label="Date">{day(x.started_at_ms)}</td>
            <td data-label="Status">{STATUS[x.status] || x.status}</td>
            <td data-label="Score" className="is-num">{x.overall ?? '—'}</td>
            <td data-label="Decision">{x.decision ? DECISION[x.decision.decision] : '—'}{x.critical_flags.length ? <span className="tta-tag is-warn" title={x.critical_flags.join('; ')}>{x.critical_flags.length} flag{x.critical_flags.length > 1 ? 's' : ''}</span> : null}</td>
            <td className="is-action"><button type="button" className="tta-btn tta-btn--secondary tta-btn--sm" disabled={busy} onClick={() => onOpenReport(x.attempt_id)}>Open report</button></td>
          </tr>)}</tbody>
        </table></div>
      </article>)}
    </div>
  </section>;
}

export default function CandidateOverview({ state, setState, request, onOpenReport, onExpired, busy }) {
  const set = (patch) => setState((s) => ({ ...s, ...patch }));
  async function load() {
    set({ loading: true, error: '' });
    try { set({ data: await request('people'), loading: false }); }
    catch (e) { if (e.status === 401) { onExpired(); return; } set({ error: e.message, loading: false }); }
  }
  useEffect(() => { if (!state.data && !state.loading) void load(); }, []);

  const data = state.data;
  const multi = useMemo(() => (data ? data.people.filter((p) => p.assessments_scored >= 2)
    .sort((a, b) => (b.average_best - a.average_best) || (b.best_single - a.best_single) || a.name.localeCompare(b.name)) : []), [data]);
  const list = useMemo(() => {
    if (!data) return [];
    const q = state.query.trim().toLowerCase();
    let rows = data.people.filter((p) => !q || [p.name, p.email, ...p.other_emails].join(' ').toLowerCase().includes(q));
    if (state.filter === 'multi') rows = rows.filter((p) => p.assessments_scored >= 2);
    else if (state.filter.startsWith('def:')) rows = rows.filter((p) => p.assessments.some((a) => a.definition_id === state.filter.slice(4)));
    const sorters = {
      scored: null, // server order: most assessments scored, then average
      average: (a, b) => (b.average_best ?? -1) - (a.average_best ?? -1),
      latest: (a, b) => b.latest_activity_ms - a.latest_activity_ms,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return sorters[state.sort] ? [...rows].sort(sorters[state.sort]) : rows;
  }, [data, state.query, state.filter, state.sort]);

  if (state.loading && !data) return <p className="tta-muted" role="status">Loading candidates…</p>;
  if (state.error && !data) return <div className="tta-alert is-error" role="alert">{state.error} <button type="button" className="tta-btn tta-btn--secondary tta-btn--sm" onClick={load}>Try again</button></div>;
  if (!data) return null;

  const person = state.personId && data.people.find((p) => p.person_id === state.personId);
  if (person) return <PersonDetail person={person} busy={busy} onBack={() => set({ personId: null })} onOpenReport={onOpenReport} />;

  const open = (id) => set({ personId: id });
  return <div className="tta-stack">
    <dl className="tta-stats">
      <div><dt>Candidates</dt><dd>{data.totals.people}</dd></div>
      <div><dt>Took 2 or more assessments</dt><dd>{data.totals.multi_assessment_people}</dd></div>
      <div><dt>Attempts</dt><dd>{data.totals.attempts}</dd></div>
    </dl>
    {data.totals.matched_by_email > 0 && <p className="tta-note">{data.totals.matched_by_email} {data.totals.matched_by_email === 1 ? 'candidate is' : 'candidates are'} linked by email only, because their attempts predate ID numbers being stored.</p>}

    <section className="tta-panel" aria-labelledby="tta-multi">
      <div className="tta-panel-head">
        <div><h2 id="tta-multi">Best across several assessments</h2>
          <p className="tta-muted">People with scores in two or more assessments, ordered by the average of their best scores. Different assessments are not on the same scale, so each chip also shows their place in that assessment.</p></div>
      </div>
      {multi.length === 0 ? <p className="tta-empty">Nobody has a score in two or more assessments yet.</p> :
        <div className="tta-table-wrap"><table className="tta-table">
          <thead><tr><th scope="col" className="is-num">#</th><th scope="col">Candidate</th><th scope="col">Best score in each assessment</th><th scope="col" className="is-num">Average</th><th scope="col" className="is-num">Best</th></tr></thead>
          <tbody>{multi.slice(0, 10).map((p, i) => <tr key={p.person_id}>
            <td data-label="#" className="is-num">{i + 1}</td>
            <td data-label="Candidate"><button type="button" className="tta-link" onClick={() => open(p.person_id)}>{p.name}</button><small>{p.email}</small></td>
            <td data-label="Assessments"><AssessmentChips person={p} short /></td>
            <td data-label="Average" className="is-num"><strong>{p.average_best}</strong></td>
            <td data-label="Best" className="is-num">{p.best_single}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>

    {data.assessments.length > 0 && <section className="tta-panel" aria-labelledby="tta-leaders">
      <h2 id="tta-leaders">Top score in each assessment</h2>
      <ul className="tta-leaders">{data.assessments.map((a) => <li key={a.definition_id}>
        <span className="tta-muted tta-small">{a.title}</span>
        <button type="button" className="tta-link" onClick={() => open(a.top.person_id)}>{a.top.name}</button>
        <span className="tta-num"><strong>{a.top.overall}</strong><span className="tta-muted">/100</span></span>
        <span className="tta-muted tta-small">{a.scored_people} scored{a.tied_at_top > 1 ? ` · ${a.tied_at_top} share first` : ''}</span>
      </li>)}</ul>
    </section>}

    <section className="tta-panel" aria-labelledby="tta-all">
      <div className="tta-panel-head">
        <h2 id="tta-all">All candidates</h2>
        <button type="button" className="tta-btn tta-btn--secondary tta-btn--sm" onClick={load} disabled={state.loading}>{state.loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      <div className="tta-toolbar">
        <label className="tta-field tta-field--grow"><span>Search</span>
          <input type="search" value={state.query} onChange={(e) => set({ query: e.target.value, shown: PAGE })} placeholder="Name or email" /></label>
        <label className="tta-field"><span>Show</span>
          <select value={state.filter} onChange={(e) => set({ filter: e.target.value, shown: PAGE })}>
            <option value="all">Everyone</option>
            <option value="multi">2 or more assessments</option>
            {data.assessments.map((a) => <option key={a.definition_id} value={'def:' + a.definition_id}>Took {a.title}</option>)}
          </select></label>
        <label className="tta-field"><span>Sort by</span>
          <select value={state.sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="scored">Most assessments</option>
            <option value="average">Average of best scores</option>
            <option value="latest">Latest activity</option>
            <option value="name">Name</option>
          </select></label>
      </div>
      <p className="tta-muted tta-small" aria-live="polite">{list.length} {list.length === 1 ? 'candidate' : 'candidates'}</p>
      {list.length === 0 ? <p className="tta-empty">No candidates match.</p> : <>
        <div className="tta-table-wrap"><table className="tta-table tta-table--rows">
          <thead><tr><th scope="col">Candidate</th><th scope="col">Assessments</th><th scope="col" className="is-num">Average</th><th scope="col">Latest</th></tr></thead>
          <tbody>{list.slice(0, state.shown).map((p) => <tr key={p.person_id}>
            <td data-label="Candidate"><button type="button" className="tta-link" onClick={() => open(p.person_id)}>{p.name}</button><small>{p.email}</small></td>
            <td data-label="Assessments"><AssessmentChips person={p} short /></td>
            <td data-label="Average" className="is-num">{p.average_best ?? '—'}</td>
            <td data-label="Latest">{day(p.latest_activity_ms)}</td>
          </tr>)}</tbody>
        </table></div>
        {list.length > state.shown && <button type="button" className="tta-btn tta-btn--secondary" onClick={() => set({ shown: state.shown + PAGE })}>Show {Math.min(PAGE, list.length - state.shown)} more</button>}
      </>}
    </section>
  </div>;
}
