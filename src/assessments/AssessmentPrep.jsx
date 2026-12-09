import React, { useEffect, useRef, useState } from 'react';
import { recapSections } from './prep/index.js';
import { prepFeedback } from './prep-feedback.js';
import './spreadsheet.css';

// Keeps a spaced amount such as 17 570.00 on one line.
const keepAmounts = text => String(text).replace(/(\d) (?=\d{3}\b)/g, '$1\u00a0');

/* Preparation before an assessment: a notice on the welcome page, a one-page recap and a scenario
   practice in the assessment's own formats. Nothing here is timed, scored or saved. Shown only when
   the catalogue reports prep_available for the published version (functions/lib/assessment-catalog.js). */

// Moves focus to the step heading when a step opens, so keyboard and screen-reader users start at the top.
function useStepHeading() {
  const ref = useRef(null);
  useEffect(() => { window.scrollTo?.(0, 0); ref.current?.focus(); }, []);
  return ref;
}

export function PrepNotice({ prep, onPrepare, onSkip }) {
  return <div className="ca-prep-notice">
    <h2 id="ca-prep-heading">Prepare before you start (about {prep.minutes} minutes)</h2>
    <p>{prep.notice}</p>
    <div className="ca-welcome-actions">
      <button className="ca-btn ca-btn--primary" type="button" onClick={onPrepare}>Prepare first · about {prep.minutes} min <span aria-hidden="true">→</span></button>
      <button className="ca-btn ca-btn--quiet" type="button" onClick={onSkip}>Skip to your details</button>
    </div>
  </div>;
}

export function PrepRecap({ prep, sectionTitles, onContinue, onBack }) {
  const heading = useStepHeading();
  const sections = recapSections(prep, sectionTitles);
  return <main className="tta-shell ca-prep" id="main-content">
    <div className="tta-section-header">
      <div className="tta-kicker">Step 1 of 2 · Recap</div>
      <h1 ref={heading} tabIndex={-1}>What this assessment covers</h1>
      <p>A short refresher, section by section. About three minutes to read. Nothing here is timed or saved.</p>
    </div>
    <ol className="ca-prep-sections">
      {sections.map(section => <li key={section.number} className={'ca-prep-section' + (section.practical ? ' is-practical' : '')}>
        <h2><span className="ca-prep-num">{section.number}</span> {section.title}{section.practical && <span className="ca-prep-tag">Practical</span>}</h2>
        <p className="ca-prep-outcome"><strong>You will be asked to:</strong> {section.outcome.charAt(0).toLowerCase() + section.outcome.slice(1)}</p>
        <h3>Brush up on</h3>
        <ul>{section.brushUp.map(line => <li key={line}>{line}</li>)}</ul>
        <p className="ca-prep-note">{section.notes}</p>
        {section.method && <><h3>Method</h3><ol className="ca-prep-method">{section.method.map(step => <li key={step}>{step}</li>)}</ol></>}
      </li>)}
    </ol>
    <div className="tta-run-actions">
      <button type="button" className="tta-back" onClick={onBack}>Back</button>
      <button type="button" className="tta-submit" onClick={onContinue}>Continue to practice <span aria-hidden="true">→</span></button>
    </div>
  </main>;
}

function PrepDocument({ practice }) {
  return <div className="tta-doc"><h2 className="tta-doc-title">{practice.docTitle}</h2>
    <div className="tta-doc-scroll" tabIndex={0} role="region" aria-label={practice.docTitle}><table aria-label={'Practice document: ' + practice.docTitle}>
      <thead><tr>{practice.docHeaders.map((heading, index) => <th key={heading} scope="col" className={index === 1 ? 'is-amount' : undefined}>{heading}</th>)}</tr></thead>
      <tbody>{practice.rows.map(row => <tr key={row[0]}><td>{row[0]}</td><td className="is-amount">{keepAmounts(row[1])}</td></tr>)}</tbody>
    </table></div></div>;
}

function Feedback({ feedback, hint }) {
  return <p className="ca-prep-feedback" role="status" aria-live="polite">{feedback
    ? <><strong>{feedback.correct ? 'Correct.' : 'Not quite.'}</strong> {!feedback.correct && <>Right answer: {keepAmounts(feedback.answer)}. </>}{keepAmounts(feedback.explanation)}</>
    : hint}</p>;
}

export function PrepPractice({ prep, onContinue, onBack }) {
  const heading = useStepHeading();
  const [responses, setResponses] = useState({});
  const [checked, setChecked] = useState({});
  const { practice } = prep;
  const firstDoc = practice.items.findIndex(item => item.usesDoc);
  const set = (id, value, check = true) => { setResponses(old => ({ ...old, [id]: value })); setChecked(old => ({ ...old, [id]: check })); };
  return <main className="tta-shell tta-battery tta-practice ca-prep" id="main-content">
    <div className="tta-section-header">
      <div className="tta-kicker">Step 2 of 2 · Practice</div>
      <h1 ref={heading} tabIndex={-1}>Practise the line of questioning</h1>
      <p>{practice.items.length} questions in the same formats as the assessment, on a different scenario. They are not scored or saved, and the timer has not started.</p>
    </div>
    {practice.items.map((item, index) => {
      const chosen = responses[item.id];
      const pendingMulti = item.type === 'multi' && (chosen || []).length < item.answer.length;
      const feedback = checked[item.id] && !pendingMulti ? prepFeedback(item, chosen) : null;
      const doc = index === firstDoc ? <PrepDocument practice={practice} /> : null;
      if (item.type === 'cell') {
        const inputId = 'prep-' + item.id;
        const check = () => set(item.id, chosen || '', String(chosen || '').trim() !== '');
        return <section key={item.id} className="tta-battery-section">{doc}
          <div className="tta-question tta-cell-item">
            <label htmlFor={inputId}><span className="tta-qnum">{index + 1}</span> {keepAmounts(item.prompt)}</label>
            <div className="tta-answer-row"><span className="tta-answer-prefix" aria-hidden="true">Answer</span>
              <input id={inputId} className="tta-answer-input" inputMode="decimal" placeholder="For example 12 500.00" value={chosen || ''} maxLength={40} autoComplete="off" spellCheck={false}
                onChange={event => set(item.id, event.target.value, false)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); check(); } }} />
              <button type="button" className="ca-btn ca-btn--quiet ca-prep-check" onClick={check}>Check</button></div>
            <Feedback feedback={feedback} hint="Type an amount and choose Check to see feedback." />
          </div></section>;
      }
      return <section key={item.id} className="tta-battery-section">{doc}
        <fieldset className="tta-question">
          <legend><span className="tta-qnum">{index + 1}</span> {item.prompt}</legend>
          {item.type === 'multi' && <p className="tta-sheet-help">Select {item.answer.length}.</p>}
          {item.options.map(option => {
            const selected = item.type === 'single' ? chosen === option.id : (chosen || []).includes(option.id);
            return <label key={option.id} className={'tta-choice' + (selected ? ' tta-choice-selected' : '')}>
              <input type={item.type === 'single' ? 'radio' : 'checkbox'} name={item.id} value={option.id} checked={selected}
                onChange={event => set(item.id, item.type === 'single' ? option.id : event.target.checked ? [...(chosen || []), option.id] : (chosen || []).filter(id => id !== option.id))} />
              <span>{option.text}</span>
            </label>;
          })}
          <Feedback feedback={feedback} hint={pendingMulti && (chosen || []).length ? `Select ${item.answer.length - chosen.length} more to see feedback.` : 'Choose an answer to see feedback.'} />
        </fieldset></section>;
    })}
    <div className="tta-run-actions">
      <button type="button" className="tta-back" onClick={onBack}>Back to recap</button>
      <button type="button" className="tta-submit" onClick={onContinue}>Continue to your details <span aria-hidden="true">→</span></button>
    </div>
  </main>;
}
