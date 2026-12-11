/* Shared header and footer for the four public pages (/, /profile,
   /profile/finance, /downloads). Each page passes its own navigation as
   children so its scroll-tracking stays with the page. */
import { useEffect, useRef, useState } from 'react';
import './public.css';

export function PubArrow() {
  return (
    <svg className="pub-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

export function PubDownload() {
  return (
    <svg className="pub-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 3v13M6 10l6 6 6-6M4 21h16" />
    </svg>
  );
}

export function PubLogo({ src, href = '/', sub }) {
  return (
    <a className="pub-logo" href={href} aria-label="Talent Tree home">
      <img src={src} alt="" width="132" height="108" />
      <span aria-hidden="true">
        <span className="pub-logo-name">Talent Tree</span>
        {sub ? <span className="pub-logo-sub">{sub}</span> : null}
      </span>
    </a>
  );
}

/** Sticky header. `children` are the nav links; `cta` sits at the end of the nav. */
export function PubHeader({ logo, label = 'Primary navigation', children, cta = null }) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') { setOpen(false); toggleRef.current?.focus(); }
    };
    const onResize = () => { if (window.innerWidth > 1100) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); };
  }, [open]);

  return (
    <header className="pub-header">
      <div className="pub-shell pub-header-inner">
        {logo}
        <nav
          id="pub-navigation"
          className={`pub-nav${open ? ' is-open' : ''}`}
          aria-label={label}
          onClick={(event) => { if (event.target.closest('a')) setOpen(false); }}
        >
          {children}
          {cta}
        </nav>
        <button
          ref={toggleRef}
          className="pub-menu"
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-controls="pub-navigation"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span /><span />
        </button>
      </div>
    </header>
  );
}

const SITE_LINKS = [
  ['Home', '/'],
  ['Company profile', '/profile'],
  ['Finance search', '/profile/finance'],
  ['Terms of business', '/downloads'],
];

export function PubFooter({ about, pageLinks = null, pageLabel = 'On this page', email = 'hello@talenttree.co.za' }) {
  return (
    <footer className="pub-footer">
      <div className="pub-shell">
        <div className="pub-footer-grid">
          <div>
            <p className="pub-footer-word" aria-hidden="true">Talent Tree</p>
            <p className="pub-footer-about">{about}</p>
          </div>
          <nav aria-label="Talent Tree pages">
            <h2>Pages</h2>
            {SITE_LINKS.map(([text, href]) => <a key={href} href={href}>{text}</a>)}
            <a href="/staff" rel="nofollow">Staff sign-in</a>
          </nav>
          {pageLinks ? (
            <nav aria-label={pageLabel}>
              <h2>{pageLabel}</h2>
              {pageLinks}
            </nav>
          ) : null}
        </div>
        <div className="pub-footer-legal">
          <p>© 2026 Talent Tree Consulting, South Africa</p>
          <p><a className="email-link" href={`mailto:${email}`}>{email}</a></p>
        </div>
      </div>
    </footer>
  );
}
