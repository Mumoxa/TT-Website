import React, { useEffect, useRef, useState } from 'react';
import talentTreeLogo from '../../Talent Tree Logo 2026 (1).png';
import './assessment.css';
import './candidate-ui.css';
import {useAssessmentCatalog} from './catalog-client.js';
import { InstructionText } from './InstructionText.jsx';
import ScreeningFields, {emptyScreening, SCREENING_FIELD_IDS} from './ScreeningFields.jsx';
import {normalizeScreening} from './screening.js';
import {AssessmentPractice} from './AssessmentPractice.jsx';
import {practiceForSlug} from './practice-tables.js';
import {PrepNotice, PrepRecap, PrepPractice} from './AssessmentPrep.jsx';
import {prepForSlug} from './prep/index.js';
import {INTEGRITY_STATEMENT, INTEGRITY_STATEMENT_VERSION} from './integrity.js';
import {PERSONALITY_NOTICE, PERSONALITY_NOTICE_VERSION} from './personality-notice.js';

/**
 * Candidate-facing assessment UI. Behaviour (validation, Start payload, timer, autosave,
 * submission) is unchanged from the previous release; this file only changes presentation
 * and the two pieces of copy that previously hard-coded the assessment's shape.
 * The on-screen timer is display-only; the server-side timer enforces the deadline.
 */

/* Sticky navigation for the public catalogue (landing page). Transparent over the hero,
   becomes a dark glass bar after 16px of scroll (DESIGN.md, header & navigation). */
function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return (
    <header className={'ca-nav' + (scrolled ? ' is-scrolled' : '')}>
      <div className="ca-shell ca-nav-inner">
        <a className="ca-brand" href="/assessments">
          <img src={talentTreeLogo} alt="" width="42" height="42" />
          <span>Talent Tree <small>Assessments</small></span>
        </a>
        <nav aria-label="Assessments site">
          <a href="#assessments">Assessments</a>
          <a href="#why">Why we assess</a>
          <a href="#how-it-works">How it works</a>
          <a href="#faq">FAQ</a>
          <a className="ca-btn ca-btn--light ca-btn--sm ca-nav-cta" href="#assessments">See the assessments</a>
        </nav>
      </div>
    </header>
  );
}

export function AssessmentFrame({ children, eyebrow = 'Candidate assessment', client = '', title = '', timer, variant = 'default' }) {
  if (variant === 'landing') {
    return (
      <div className="tta-page ca-page ca-page--landing">
        <LandingNav />
        {children}
      </div>
    );
  }
  return (
    <div className={'tta-page ca-page' + (timer ? ' tta-page--runner' : '')}>
      <header className="tta-topbar ca-topbar">
        <div className="tta-shell tta-topbar-inner">
          <a className="tta-brand" href="/assessments" aria-label="Talent Tree assessments">
            <img className="tta-logo" src={talentTreeLogo} alt="Talent Tree Consulting" />
            <span>Talent Tree</span>
          </a>
          <div className="tta-topbar-context"><span>{title || eyebrow}</span>{client && <small>{client}</small>}</div>
          {timer}
        </div>
      </header>
      {children}
    </div>
  );
}

function AssessmentPrivacyNotice({ withConsentLine = true, integrityChecks = false }) {
  return <section className="ca-privacy" aria-labelledby="tta-privacy-heading">
    <h2 id="tta-privacy-heading">How we use your information</h2>
    <p>Talent Tree Consulting collects your first name, surname, email address, contact number, South African ID number, earliest available start date and travel details. We use them to assess your practical skills for the role and to arrange your start if you are selected.</p>
    <p>Recruiters at Talent Tree see these details. We retain your assessment results and attempt history. Your ID number is used to link your attempts and is masked in reports.</p>
    {integrityChecks && <p>During the assessment we also record each time you leave the assessment page and for how long, how often text from outside the assessment is pasted into an answer, and blocked copy attempts. We do not record your screen, camera or keystrokes. Recruiters see this record with your results.</p>}
    <p>Providing this information is voluntary, but without it we cannot assess you for the role. You can ask us to see, correct or delete your information, or object to this processing, at <a href="mailto:hello@talenttree.co.za">hello@talenttree.co.za</a>. You may also lodge a complaint with the Information Regulator at <a href="https://inforegulator.org.za" target="_blank" rel="noopener noreferrer">inforegulator.org.za</a>.</p>
    {withConsentLine && <p>Ticking the box below means you agree to this processing.</p>}
  </section>;
}
function PersonalityPrivacyNotice({ withConsentLine = true }) {
  return <section className="ca-privacy" aria-labelledby="tta-privacy-heading">
    <h2 id="tta-privacy-heading">How we use your information</h2>
    {PERSONALITY_NOTICE.map((line, i) => <p key={i}>{line.split(/(hello@talenttree\.co\.za|inforegulator\.org\.za)/).map((part, j) =>
      part === 'hello@talenttree.co.za' ? <a key={j} href="mailto:hello@talenttree.co.za">{part}</a>
      : part === 'inforegulator.org.za' ? <a key={j} href="https://inforegulator.org.za" target="_blank" rel="noopener noreferrer">{part}</a>
      : part)}</p>)}
    {withConsentLine && <p>Ticking the box below means you agree to this processing.</p>}
  </section>;
}
const cleanName = value => value.trim().replace(/\s+/g, ' ');

/* Shown after the details are valid and before the attempt starts. The timer starts only on OK. */
function StartBriefing({ instructions, durationMinutes, onConfirm, onCancel, isStarting, personality = false, reasoningCount = 0, parallelForms = false }) {
  const okRef = React.useRef(null);
  React.useEffect(() => { okRef.current?.focus(); }, []);
  return (
    <div className="ca-modal-backdrop" onKeyDown={(e) => { if (e.key === 'Escape' && !isStarting) onCancel(); }}>
      <div className="ca-modal" role="dialog" aria-modal="true" aria-labelledby="ca-brief-title" aria-describedby="ca-brief-text">
        <h2 id="ca-brief-title">{personality ? 'Before you begin' : 'Before the timer starts'}</h2>
        <div id="ca-brief-text" className="ca-brief-text"><InstructionText text={personality ? `Part 1 has 50 short statements, five to a screen: choose how accurately each one describes you. Every statement must be answered before you can submit.${reasoningCount > 0 ? ` Then come ${reasoningCount} short numeric and cognitive reasoning questions, each with one correct answer. You may use a calculator, and you may leave these blank.` : ''} Your answers save as you go.` : (instructions || `You have ${durationMinutes} minutes, including reading. Your work saves automatically.`)} /></div>
        <p className="ca-modal-note">{personality ? `The ${durationMinutes}-minute timer starts when you click OK and cannot be paused. You can take this assessment once with your ID number.` : `The ${durationMinutes}-minute timer starts when you click OK. It cannot be paused or reset. Starting uses one of your 2 attempts, even if you do not submit. Treat this as your real attempt: a second attempt ${parallelForms ? 'uses different questions and ' : ''}is final.`}</p>
        <div className="ca-modal-actions">
          <button type="button" className="ca-btn ca-btn--quiet" onClick={onCancel} disabled={isStarting}>Back</button>
          <button ref={okRef} type="button" className="ca-btn ca-btn--primary" onClick={onConfirm} disabled={isStarting}>{isStarting ? 'Starting…' : personality ? 'OK, begin' : 'OK, start the timer'}</button>
        </div>
      </div>
    </div>
  );
}

export function AssessmentWelcome({client='',assessmentTitle='Assessment',durationMinutes=10,sectionTitles,itemCount,onStart,isStarting=false,error='',startInstructions='',slug='',kind='',parallelForms=false,integrityChecks=false,prepAvailable=false}) {
  const personality = kind === 'personality';
  // Reasoning questions exist only on versions that carry them; never assume a count.
  const reasoningCount = personality && Number.isInteger(itemCount) && itemCount > 50 ? itemCount - 50 : 0;
  const catalogue=useAssessmentCatalog(!sectionTitles);
  const matching=catalogue.assessments.find(item=>item.title===assessmentTitle && item.client_name===client);
  const sections=sectionTitles || matching?.section_titles || ['Technical knowledge','Practical reconciliation'];
  const activities = itemCount ?? matching?.item_count;
  // Recap and scenario practice: only where the server confirmed they cannot overlap this version.
  // Matched by slug, never by title: two published versions can share a title.
  const prepFlag=prepAvailable||catalogue.assessments.find(item=>item.slug===slug)?.prep_available===true;
  const prep=!personality&&slug&&prepFlag?prepForSlug(slug):null;
  const [view,setView]=useState('welcome');
  const [firstName,setFirstName]=useState(''),[surname,setSurname]=useState(''),[email,setEmail]=useState('');
  const [pending,setPending]=useState(null);
  // A failed start closes the briefing so the error on the form is visible; the next Start reopens it.
  useEffect(()=>{ if(error) setPending(null); },[error]);
  const [honesty,setHonesty]=useState(false);
  const [consent,setConsent]=useState(false),[screening,setScreening]=useState(emptyScreening),[validation,setValidation]=useState('');
  // Every rule is checked here, not by the browser, so a blocked start always says what is wrong
  // and moves focus to that field (native "required" bubbles were easy to miss or not shown at all).
  const [problem,setProblem]=useState(null),[tried,setTried]=useState(false);
  function firstProblem() {
    if(cleanName(firstName).length<2)return {id:'tta-first-name',message:'Enter your first name.'};
    if(cleanName(surname).length<2)return {id:'tta-last-name',message:'Enter your surname.'};
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return {id:'tta-email',message:'Enter a valid email address.'};
    try{normalizeScreening(screening,new Date(),{availability:!personality});}catch(e){return {id:SCREENING_FIELD_IDS[e.field]||null,key:e.field,message:e.message};}
    if(!consent)return {id:'tta-consent-box',message:'Tick the box to agree to this processing.'};
    if(integrityChecks&&!honesty)return {id:'tta-honesty-box',message:'Tick the box to confirm you will work on your own.'};
    return null;
  }
  // After a blocked attempt, the message follows the form as it is corrected, and clears when it is valid.
  useEffect(()=>{ if(tried){const p=firstProblem();setProblem(p);setValidation(p?p.message:'');} },[tried,firstName,surname,email,screening,consent,honesty]);
  const canStart=Boolean(onStart && !isStarting);
  const invalidProps=id=>problem?.id===id?{'aria-invalid':true,'aria-describedby':'tta-form-error'}:{};
  function handleSubmit(event) {
    event.preventDefault();if(!canStart)return;
    const p=firstProblem();
    if(p){setTried(true);setProblem(p);setValidation(p.message);if(p.id)document.getElementById(p.id)?.focus();return;}
    try {const normalized=normalizeScreening(screening,new Date(),{availability:!personality});setValidation('');setProblem(null);setPending({...normalized,first_name:cleanName(firstName),surname:cleanName(surname),email:email.trim().toLowerCase(),consent_acknowledged:true,...(integrityChecks?{integrity_statement_version:INTEGRITY_STATEMENT_VERSION}:{}),...(personality?{personality_notice_version:PERSONALITY_NOTICE_VERSION}:{})});}
    catch(e){setValidation(e.message);}
  }
  if(prep&&view==='prep')return <AssessmentFrame client={client}><PrepRecap prep={prep} sectionTitles={sections} onContinue={()=>setView('prep-practice')} onBack={()=>setView('welcome')}/></AssessmentFrame>;
  if(prep&&view==='prep-practice')return <AssessmentFrame client={client}><PrepPractice prep={prep} onContinue={()=>setView('form')} onBack={()=>setView('prep')}/></AssessmentFrame>;
  if(view==='practice')return <AssessmentFrame><AssessmentPractice practice={practiceForSlug(slug)} onContinue={()=>setView('form')} onBack={()=>setView('welcome')}/></AssessmentFrame>;
  return <AssessmentFrame client={client}>
    <main className="ca-welcome" id="main-content">
      <div className="ca-welcome-intro">
        <h1>{assessmentTitle}</h1>
        {personality ? <dl className="ca-facts">
          <div><dt>Time</dt><dd>{durationMinutes} min</dd></div>
          <div><dt>Statements</dt><dd>50</dd></div>
          {reasoningCount > 0 && <div><dt>Reasoning</dt><dd>{reasoningCount} questions</dd></div>}
        </dl> : <dl className="ca-facts">
          <div><dt>Time</dt><dd>{durationMinutes} min</dd></div>
          <div><dt>Sections</dt><dd>{sections.length}</dd></div>
          {activities!=null && <div><dt>Questions</dt><dd>{activities}</dd></div>}
        </dl>}
        <section aria-labelledby="ca-expect-heading">
          <h2 id="ca-expect-heading">What to expect</h2>
          {personality ? <ul className="ca-checklist">
            <li>You will read 50 short statements, such as "Am always prepared." For each one, choose how accurately it describes you, from Very inaccurate to Very accurate.</li>
            <li>The statements are a self-description, with no right or wrong answers. Answer as you generally are now; your first reaction is usually the most accurate.</li>
            {reasoningCount > 0 && <li>Then answer {reasoningCount} short numeric and cognitive reasoning questions. Each has one correct answer, and you may use a calculator.</li>}
            <li>You have {durationMinutes} minutes in total. The timer starts when you click OK.</li>
            <li>Answer all 50 statements: you cannot submit with a blank statement.{reasoningCount > 0 ? ' You may leave a reasoning question blank.' : ''} Your answers save as you go, and you can review everything before you submit.</li>
            <li>Have your ID number ready. You can take this assessment once.</li>
          </ul> : <ul className="ca-checklist">
            <li>You see the instructions first. The timer starts only when you click OK, and keeps running if you reload or close the page.</li>
            <li>Choose answers, and type amounts in the box under each practical task. You may use a calculator and scrap paper.</li>
            <li>Answers save automatically. You see your results when you submit.</li>
            <li>Use a laptop or desktop and have your ID number ready.</li>
            {integrityChecks && <li>Work on your own: no other people, AI tools such as ChatGPT, or websites. Copying the questions is switched off, and each time you leave the assessment page the time is recorded for the recruiter.</li>}
            <li>You have 2 attempts, and every start counts. Treat your first as your real attempt. A second attempt {parallelForms ? 'uses different questions and ' : ''}is final, so keep it for when something goes wrong, such as a power or connection failure.</li>
          </ul>}
        </section>
      </div>
      <section className="tta-registration ca-registration ca-panel" aria-label={view==='form'?'Candidate details':'Before starting'}>
        {!onStart ? <><p role="status">Choose an assessment to begin.</p><a className="ca-link" href="/assessments">View assessments <span aria-hidden="true">→</span></a></> : view==='welcome' ? <>
          {prep ? <PrepNotice prep={prep} onPrepare={()=>setView('prep')} onSkip={()=>setView('form')}/> : <>
          <div className="ca-welcome-actions">
            <button className="ca-btn ca-btn--primary" type="button" onClick={()=>setView('form')}>Continue to details</button>
            {!personality && <button className="ca-btn ca-btn--quiet" type="button" onClick={()=>setView('practice')}>Try the practice</button>}
          </div>
          {!personality && <p className="tta-form-note">Practice has three untimed questions. It is not scored or saved.</p>}
          </>}
          {personality ? <PersonalityPrivacyNotice withConsentLine={false}/> : <AssessmentPrivacyNotice withConsentLine={false} integrityChecks={integrityChecks}/>}
          {error && <p className="tta-error" role="alert">{error}</p>}
        </> : <>
          <h2>Your details</h2>
          {!personality && (prep ? <button className="ca-link tta-practice-link" type="button" onClick={()=>setView('prep')}>Recap and practice</button>
            : <button className="ca-link tta-practice-link" type="button" onClick={()=>setView('practice')}>Try the practice</button>)}
          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="tta-first-name">First name</label><input id="tta-first-name" value={firstName} onChange={e=>setFirstName(e.target.value)} autoComplete="given-name" maxLength={100} required {...invalidProps('tta-first-name')}/>
            <label htmlFor="tta-last-name">Surname</label><input id="tta-last-name" value={surname} onChange={e=>setSurname(e.target.value)} autoComplete="family-name" maxLength={100} required {...invalidProps('tta-last-name')}/>
            <label htmlFor="tta-email">Email address</label><input id="tta-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" maxLength={254} required {...invalidProps('tta-email')}/>
            <ScreeningFields value={screening} onChange={setScreening} availability={!personality} invalidField={problem?.key||null} errorId="tta-form-error"/>
            {personality ? <PersonalityPrivacyNotice/> : <AssessmentPrivacyNotice integrityChecks={integrityChecks}/>}
            <label className="tta-consent"><input id="tta-consent-box" type="checkbox" checked={consent} required {...invalidProps('tta-consent-box')} onChange={e=>setConsent(e.target.checked)}/><span>I agree to this processing.</span></label>
            {integrityChecks && <label className="tta-consent"><input id="tta-honesty-box" type="checkbox" checked={honesty} required {...invalidProps('tta-honesty-box')} onChange={e=>setHonesty(e.target.checked)}/><span>{INTEGRITY_STATEMENT}</span></label>}
            {(validation||error) && <p id="tta-form-error" className="tta-error" role="alert">{validation||error}</p>}
            <button className="ca-btn ca-btn--primary ca-btn--block" type="submit" disabled={!canStart}>{isStarting?(personality?'Starting…':'Starting assessment…'):(personality?'Continue':'Start assessment')} <span className="ca-arrow" aria-hidden="true">↗</span></button>
            <p className="tta-form-note">{personality ? 'Nothing has started yet. You will see a short briefing next.' : 'The timer has not started. You will see the instructions next, and the timer starts only when you click OK.'}</p>
          </form>
        </>}
      </section>
      {pending && <StartBriefing parallelForms={parallelForms} personality={personality} reasoningCount={reasoningCount} instructions={startInstructions} durationMinutes={durationMinutes} isStarting={isStarting}
        onCancel={()=>setPending(null)} onConfirm={()=>onStart(pending)} />}
    </main>
  </AssessmentFrame>;
}

/** Display-only clock. The backend MUST reject updates after expiresAt. */
export function AssessmentTimer({ expiresAt, onExpired }) {
  const expiryMs = Date.parse(expiresAt);
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, expiryMs - Date.now()));
  const didExpire = useRef(false);
  const expiryCallback=useRef(onExpired);expiryCallback.current=onExpired;
  useEffect(() => {
    didExpire.current = false;
    const initialRemaining=Math.max(0,expiryMs-Date.now());
    const anchor=performance.now();
    const tick = () => {
      const ms = Math.max(0, initialRemaining-(performance.now()-anchor));
      setRemainingMs(ms);
      if (ms === 0 && !didExpire.current) {
        didExpire.current = true;
        expiryCallback.current?.();
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [expiryMs]);
  const seconds = Math.ceil(remainingMs / 1000);
  const [announcement, setAnnouncement] = useState('');
  const lastMinute = useRef(null);
  useEffect(() => {
    const minute = Math.ceil(seconds / 60);
    if (lastMinute.current !== null && minute < lastMinute.current && minute > 0) {
      setAnnouncement(minute === 1 ? 'One minute remaining. This is the final minute.' : minute + ' minutes remaining.');
    }
    // Spoken once, then cleared, so stale text ("18 minutes remaining" at 17:37) never sits beside the clock.
    if (announcement && seconds % 60 === 55) setAnnouncement('');
    lastMinute.current = minute;
  }, [seconds]);
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return (
    <div className={'tta-timer' + (seconds <= 60 ? ' tta-timer-urgent' : '')}
      role="timer" aria-label={'Time remaining: ' + mins + ' minutes and ' + secs + ' seconds'}>
      <span className="tta-timer-label">Time remaining</span>
      <strong aria-hidden="true">{mins}:{secs}</strong>
      <span className="tta-sr-only" aria-live="polite" aria-atomic="true">{announcement}</span>
    </div>
  );
}

export function AssessmentRunnerLayout({
  client = '',
  candidateName,
  assessmentTitle = 'Assessment',
  sectionLabel,
  sectionNumber = 1,
  totalSections = 2,
  expiresAt,
  onExpired,
  saveStatus = 'Saving automatically',
  progress: activityProgress = null,
  children,
}) {
  const sectionPercent = Math.min(100, Math.max(0, sectionNumber / totalSections * 100));
  const activityPercent = activityProgress && activityProgress.total ? Math.round(activityProgress.answered / activityProgress.total * 100) : 0;
  return (
    <AssessmentFrame client={client} title={assessmentTitle} eyebrow="Live assessment" timer={<AssessmentTimer expiresAt={expiresAt} onExpired={onExpired} />}>
      <main className="ca-runner" id="main-content">
        <aside className="ca-runner-side" aria-label="Assessment progress">
          <h1 className="tta-sr-only">{assessmentTitle}</h1>
          <p className="ca-candidate">{candidateName}</p>
          {activityProgress ? (
            <div className="ca-progress">
              <span>{activityProgress.sections} sections · {activityProgress.total} activities</span>
              <strong>Answered {activityProgress.answered} of {activityProgress.total}</strong>
              <div className="ca-progress-track" aria-hidden="true"><div style={{ width: activityPercent + '%' }} /></div>
            </div>
          ) : (
            <div className="ca-progress">
              <span>{sectionLabel}</span>
              <strong>Section {sectionNumber} of {totalSections}</strong>
              <div className="ca-progress-track" aria-hidden="true"><div style={{ width: sectionPercent + '%' }} /></div>
            </div>
          )}
          <p className="ca-save" role="status">{saveStatus}</p>
        </aside>
        <section className="ca-runner-main" aria-label={sectionLabel}>{children}</section>
      </main>
    </AssessmentFrame>
  );
}

export function AssessmentComplete({ client = '', timedOut = false, candidateName, result, attemptNumber=1, personality = false }) {
  const sections = result?.sections || [];
  return (
    <AssessmentFrame client={client} eyebrow="Assessment submitted">
      <main className="ca-complete" id="main-content">
        <div className="ca-shell ca-complete-grid">
          <header className="ca-complete-head ca-enter">
            <p className="ca-eyebrow">Submission received</p>
            <h1>{personality ? 'Thank you.' : timedOut ? 'Your time has expired.' : 'Assessment complete.'}</h1>
            <p className="ca-lead">{candidateName ? candidateName + ', your ' : 'Your '}
              {personality ? (timedOut ? 'saved answers have' : 'questionnaire has') + ' been submitted. Talent Tree will consider your profile as one part of the recruitment process.' : (timedOut ? 'saved work' : 'assessment') + ' has been submitted. Talent Tree will review your results as part of the recruitment process.'}
            </p>
            <ul className="ca-complete-meta">
              <li>Attempt {attemptNumber}</li>
              <li>{client || 'Talent Tree'}</li>
            </ul>
          </header>

          {personality ? null : result ? (
            <section className="ca-result-card" aria-labelledby="ca-results-heading">
              <div className="ca-result-hero">
                <p className="ca-score-label">Overall score</p>
                <p className="ca-score"><strong>{result.overall_score}</strong> <span>/ 100</span></p>
              </div>
              <h2 id="ca-results-heading">Your assessment results</h2>
              <ul className="ca-result-sections">
                {sections.map((section, index) => {
                  const percent = Math.max(0, Math.min(100, Number(section.percentage) || 0));
                  return (
                    <li key={index}>
                      <div className="ca-result-head"><h3>{section.title}</h3><strong>{Number.isInteger(section.out_of) ? <>{section.marks} of {section.out_of} marks <span className="ca-result-pct">({percent}%)</span></> : <>{percent}%</>}</strong></div>
                      <div className="ca-bar" role="img" aria-label={section.title + ': ' + percent + ' percent'}><span style={{ width: percent + '%' }} /></div>
                      <p>{section.feedback}</p>
                    </li>
                  );
                })}
              </ul>
              {result.sections.length > 0 && result.sections.every(section => Number.isInteger(section.out_of)) && <p className="tta-form-note">Each section carries the marks shown. Your overall score is the total of the section marks, out of 100.</p>}
              <p className="ca-result-caveat">{result.caveat}</p>
            </section>
          ) : (
            <p role="status" className="ca-state">Your results are being prepared. Reload this page to check again.</p>
          )}

          <aside className="ca-complete-side" aria-label="Next steps">
            <h2>What happens next</h2>
            <p>Your recruiter will contact you regarding next steps. You may now close this window.</p>
            <p>{personality ? 'You do not need to do anything else. The questionnaire can be taken once with each ID number.' : (attemptNumber >= 2 ? 'This was your second and final attempt.' : 'You have one more attempt only if something went wrong, such as a power or connection failure. A second attempt is final.')}</p>
            <a className="ca-btn ca-btn--quiet ca-btn--block" href="/assessments">Back to assessments</a>
          </aside>
        </div>
      </main>
    </AssessmentFrame>
  );
}
