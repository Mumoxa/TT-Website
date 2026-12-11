import React, { useEffect, useRef, useState } from 'react';
import talentTreeLogo from '../../Talent Tree Logo 2026 (1).png';
import '../assessments/admin-assessments.css';

/* /staff — sign in with an @talenttree.co.za address and an emailed one-time code.
   One session opens both internal tools. Server: functions/api/staff/[[path]].js, functions/lib/staff-auth.js. */
const TOOLS = [
  ['/admin/assessments', 'Assessment results', 'Candidate results, reports, invitations and comparative reports.'],
  ['/admin/offers', 'Offer delivery', 'Upload and send confidential employment offers.'],
];
const ALLOWED_NEXT = new Set(TOOLS.map(([href]) => href));

async function call(path, body) {
  const response = await fetch('/api/staff/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', cache: 'no-store',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json', 'x-tt-staff': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({ ok: false, message: 'Unexpected server response.' }));
  if (!response.ok || data.ok === false) throw new Error(data.message || 'Request failed.');
  return data;
}

export default function StaffSignIn() {
  const next = (() => { const n = new URLSearchParams(window.location.search).get('next'); return ALLOWED_NEXT.has(n) ? n : null; })();
  const [state, setState] = useState({ step: 'checking' }); // checking | email | code | signed-in | unavailable
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const codeInput = useRef(null);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    document.title = 'Staff sign-in — Talent Tree';
    call('session').then((s) => {
      if (s.signedIn && next) { window.location.replace(next); return; }
      setState(s.signedIn ? { step: 'signed-in', email: s.email } : s.configured ? { step: 'email' } : { step: 'unavailable' });
    }).catch(() => setState({ step: 'email' }));
    return () => meta.remove();
  }, []);

  useEffect(() => { if (state.step === 'code') codeInput.current?.focus(); }, [state.step]);

  async function sendCode(event) {
    event?.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const r = await call('code', { email });
      setCode('');
      setState({ step: 'code', email: r.email });
      setNotice(`We sent a 6-digit code to ${r.email}. It expires in 10 minutes. Check your junk folder if it does not arrive within a minute.`);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function verify(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await call('verify', { code });
      if (next) { window.location.replace(next); return; }
      setNotice('');
      setState({ step: 'signed-in', email: r.email });
    } catch (e) { setError(e.message); setCode(''); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true); setError('');
    try { await call('logout', {}); setNotice('You are signed out.'); setState({ step: 'email' }); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <div className="tta-admin-page">
    <header className="tta-admin-topbar">
      <div className="tta-admin-shell tta-admin-head-inner">
        <a href="/" className="tta-admin-brand" aria-label="Talent Tree homepage">
          <img src={talentTreeLogo} alt="Talent Tree Consulting" />
          <span><strong>Talent Tree</strong><small>Staff</small></span>
        </a>
        <span className="tta-admin-private">Staff only</span>
      </div>
    </header>
    <main className="tta-admin-shell">
      <section className="tta-admin-login" aria-labelledby="tta-staff-title">
        <h1 id="tta-staff-title">{state.step === 'signed-in' ? 'Staff tools' : 'Staff sign-in'}</h1>

        {state.step === 'checking' && <p role="status">Checking your sign-in…</p>}

        {state.step === 'unavailable' && <p className="tta-admin-error" role="alert">Staff sign-in is not configured on this deployment yet.</p>}

        {state.step === 'email' && <>
          <p>Enter your Talent Tree email address. We will email you a one-time code. Only @talenttree.co.za addresses can sign in.</p>
          <form onSubmit={sendCode}>
            <label htmlFor="tta-staff-email">Work email</label>
            <input id="tta-staff-email" type="email" inputMode="email" autoComplete="email" placeholder="name@talenttree.co.za"
              value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required autoFocus />
            <button type="submit" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Email me a code'}</button>
          </form>
        </>}

        {state.step === 'code' && <>
          {notice && <p className="tta-admin-success" role="status">{notice}</p>}
          <form onSubmit={verify}>
            <label htmlFor="tta-staff-code">6-digit code</label>
            <input id="tta-staff-code" ref={codeInput} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} required className="tta-staff-code" />
            <button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
          </form>
          <div className="tta-staff-links">
            <button type="button" className="tta-admin-textbutton" onClick={() => sendCode()} disabled={busy}>Send a new code</button>
            <button type="button" className="tta-admin-textbutton" onClick={() => { setState({ step: 'email' }); setNotice(''); setError(''); }} disabled={busy}>Use a different address</button>
          </div>
        </>}

        {state.step === 'signed-in' && <>
          <p>Signed in as <strong>{state.email}</strong>. This sign-in lasts 8 hours on this browser.</p>
          <ul className="tta-staff-tools">
            {TOOLS.map(([href, title, text]) => <li key={href}><a href={href}><strong>{title}</strong><span>{text}</span></a></li>)}
          </ul>
          <button type="button" className="tta-admin-outline" onClick={signOut} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</button>
        </>}

        {notice && state.step !== 'code' && <p className="tta-admin-success" role="status">{notice}</p>}
        {error && <p className="tta-admin-error" role="alert">{error}</p>}
      </section>
    </main>
  </div>;
}
