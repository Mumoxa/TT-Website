/* Talent Tree: public client downloads at /downloads.
   -----------------------------------------------------------------------
   A download-first page for the documents that sit next to a mandate. The
   original files live in public/downloads/ and are served as real files at
   /downloads/<filename>; this page fronts them.

   The folder holds the Terms of Business in two genuine formats: the
   archival PDF and an editable Word copy generated from ./terms.json by
   scripts/build-terms-docx.mjs. No fee percentages, registration numbers or
   invented documents appear here. Clause text lives in the documents, not
   in an accordion on this page.

   Design: the shared public layer (src/public/public.css) plus the scoped
   `td-` rules in ./downloads.css. */

import { useCallback, useEffect, useState } from 'react';
import talentTreeLogo from '../../Talent Tree Logo 2026 (1).png';
import { PubArrow, PubDownload, PubFooter, PubHeader, PubLogo } from '../public/PublicChrome.jsx';
import terms from './terms.json';
import './downloads.css';

const EMAIL = terms.email;
const mailto = (subject) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;

const DOCX_HREF = '/downloads/Talent-Tree-Terms-of-Business.docx';
const DOCX_NAME = 'Talent-Tree-Terms-of-Business.docx';

/* The documents in the folder. Each href is a real static file in
   public/downloads/. Sizes are the live byte sizes of those files. */
const FILES = [
  {
    id: 'pdf',
    format: 'PDF',
    label: 'Terms of Business (PDF)',
    fileName: terms.fileName,
    href: terms.href,
    size: '30 KB',
    hint: 'Archival copy. Print it or file it in a vendor folder.',
    announce: 'The terms of business PDF',
  },
  {
    id: 'docx',
    format: 'Word',
    label: 'Terms of Business (Word)',
    fileName: DOCX_NAME,
    href: DOCX_HREF,
    size: '15 KB',
    hint: 'Editable copy, for letterhead or a mandate variation.',
    announce: 'The terms of business Word copy',
  },
];

/* Short orientation to the work the terms govern. Drawn from the published
   terms content (summary, preamble, Application clause), never invented. */
const scopeItems = [
  {
    title: 'Specialist search',
    text: 'Direct headhunting for the scarce, niche skills clients compete for: people who were not looking and do not answer job ads.',
  },
  {
    title: 'Executive search',
    text: 'Discreet search for senior and executive appointments, run as an extension of the client’s own team with the discretion they would use themselves.',
  },
  {
    title: 'Market mapping',
    text: 'Mapping the relevant market as a standalone deliverable, charged on the basis confirmed when the brief is accepted.',
  },
  {
    title: 'Team builds and advisory',
    text: 'Selective team builds and related talent-advisory work, each governed by these same terms unless a signed mandate varies them.',
  },
];

const chapters = [
  ['folder', 'Files'],
  ['scope', 'What it covers'],
  ['contact', 'Contact'],
];

export default function DownloadsApp() {
  const [activeChapter, setActiveChapter] = useState('folder');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Downloads | Talent Tree Terms of Business';
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta ? meta.getAttribute('content') : null;
    if (meta) {
      meta.setAttribute(
        'content',
        'Download Talent Tree Consulting’s terms of business as a PDF or an editable Word copy. Specialist and executive search, South Africa.'
      );
    }
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) meta.setAttribute('content', previousDescription);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const marker = window.innerHeight * 0.34;
      let current = chapters[0][0];
      chapters.forEach(([id]) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= marker) current = id;
      });
      setActiveChapter(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const announceDownload = useCallback((label) => {
    setStatus(`${label} should begin downloading now.`);
    window.setTimeout(() => setStatus(''), 3600);
  }, []);

  return (
    <div className="pub td" id="downloads-top">
      <a className="skip-link" href="#downloads-main">Skip to downloads</a>

      <PubHeader
        logo={<PubLogo src={talentTreeLogo} sub="Client downloads" />}
        label="Downloads sections"
        cta={(
          <a
            className="pub-btn"
            href={terms.href}
            download={terms.fileName}
            onClick={() => announceDownload('The terms of business PDF')}
          >
            Download terms
            <PubDownload />
          </a>
        )}
      >
        {chapters.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={activeChapter === id ? 'true' : undefined}>
            {label}
          </a>
        ))}
      </PubHeader>

      <main id="downloads-main" tabIndex={-1}>
        <section className="td-cover" aria-labelledby="downloads-heading">
          <div className="pub-shell td-cover-grid">
            <div className="td-cover-main">
              <p className="pub-label td-kind">Client downloads</p>
              <h1 id="downloads-heading" className="pub-display">The folder our clients keep on file.</h1>
              <p className="pub-lede">
                A public folder for the documents that sit next to a mandate. There is no login and
                no form to fill in. It holds the Terms of Business that govern every specialist
                search, executive search, market mapping and selective team build we run.
              </p>
              <div className="td-cover-actions">
                <a
                  className="pub-btn"
                  href={terms.href}
                  download={terms.fileName}
                  onClick={() => announceDownload('The terms of business PDF')}
                >
                  Download terms of business
                  <PubDownload />
                </a>
                <a
                  className="pub-btn pub-btn-line"
                  href={DOCX_HREF}
                  download={DOCX_NAME}
                  onClick={() => announceDownload('The terms of business Word copy')}
                >
                  Get the Word copy
                  <PubDownload />
                </a>
                <a className="pub-link pub-label" href="#folder">See both files</a>
              </div>
            </div>

            <dl className="td-facts">
              <div><dt>Document</dt><dd>Terms of Business</dd></div>
              <div><dt>Version</dt><dd>{terms.version}</dd></div>
              <div><dt>Effective</dt><dd>{terms.effective}</dd></div>
              <div><dt>Formats</dt><dd>PDF and Word</dd></div>
            </dl>
          </div>
        </section>

        <section className="pub-section" id="folder" aria-labelledby="folder-heading">
          <div className="pub-shell">
            <div className="td-head">
              <h2 id="folder-heading" className="pub-h2">One document, in two formats</h2>
              <p className="pub-prose">
                The same terms as a print-and-archive PDF and an editable Word copy. Each sits at a
                stable public address under <code>/downloads/</code>, so it can be attached to a
                mandate email or filed with your vendor records.
              </p>
            </div>

            <div className="td-files" role="list" aria-label="Documents in this folder">
              {FILES.map((file) => (
                <div className="td-file" role="listitem" key={file.id}>
                  <p className="td-file-format" aria-hidden="true">{file.format}</p>
                  <div className="td-file-body">
                    <h3 className="pub-h3">
                      <a
                        href={file.href}
                        download={file.fileName}
                        onClick={() => announceDownload(file.announce)}
                      >
                        {file.label}
                      </a>
                    </h3>
                    <p className="td-file-hint">{file.hint}</p>
                    <p className="pub-small">
                      <code>{`talenttree.co.za${file.href}`}</code>
                    </p>
                  </div>
                  <p className="td-file-size pub-small pub-num">{file.size}</p>
                  <a
                    className="pub-btn pub-btn-line td-file-action"
                    href={file.href}
                    download={file.fileName}
                    onClick={() => announceDownload(file.announce)}
                    aria-label={`Download ${file.label}, ${file.size}`}
                  >
                    Download
                    <PubDownload />
                  </a>
                </div>
              ))}
            </div>

            <p className="td-foot pub-small">
              Version {terms.version}, effective {terms.effective}. Need a signed copy on letterhead,
              or a variation for a specific brief?{' '}
              <a className="pub-link" href={mailto('Terms of business: signed copy or variation')}>Email us</a>.
            </p>
          </div>
        </section>

        <section className="pub-section pub-grey" id="scope" aria-labelledby="scope-heading">
          <div className="pub-shell">
            <div className="td-head">
              <h2 id="scope-heading" className="pub-h2">What the terms govern</h2>
              <p className="pub-prose">
                The full sixteen clauses live in the documents. Here is a short orientation to the
                work they cover, and the two points most clients ask about first.
              </p>
            </div>

            <dl className="td-scope">
              {scopeItems.map((item) => (
                <div key={item.title}>
                  <dt className="pub-h3">{item.title}</dt>
                  <dd>{item.text}</dd>
                </div>
              ))}
            </dl>

            <div className="td-acceptance">
              <p>
                Instructing us, accepting a shortlist, or interviewing a candidate we have introduced
                constitutes acceptance of these terms, unless a signed mandate says otherwise. An
                introduction stays valid for twelve months.
              </p>
              <a
                className="pub-btn"
                href={terms.href}
                download={terms.fileName}
                onClick={() => announceDownload('The terms of business PDF')}
              >
                Keep the full terms on file
                <PubDownload />
              </a>
            </div>
          </div>
        </section>

        <section className="pub-section pub-blue td-contact" id="contact" aria-labelledby="contact-heading">
          <div className="pub-shell td-contact-grid">
            <div>
              <h2 id="contact-heading" className="pub-h2">Want a signed copy, or a clause changed?</h2>
              <p className="pub-lede">
                We put any variation for a particular brief in writing before work starts, then add it
                to the folder so your procurement team has one source of truth.
              </p>
            </div>
            <div className="td-contact-side">
              <h3 className="pub-h3">Client documents</h3>
              <p>Terms, mandate wording and anything your vendor desk needs on file.</p>
              <a className="td-email" href={mailto('Client documents, Talent Tree')}>{EMAIL}</a>
              <div className="td-cover-actions">
                <a className="pub-btn" href={mailto('Client documents, Talent Tree')}>
                  Email us
                  <PubArrow />
                </a>
                <a
                  className="pub-btn pub-btn-line"
                  href={terms.href}
                  download={terms.fileName}
                  onClick={() => announceDownload('The terms of business PDF')}
                >
                  Download the PDF
                  <PubDownload />
                </a>
              </div>
              <p className="pub-status" role="status" aria-live="polite">{status}</p>
            </div>
          </div>
        </section>
      </main>

      <PubFooter
        about="Client documents for Talent Tree Consulting, South Africa. Established 2013."
        pageLabel="Downloads"
        pageLinks={(
          <>
            <a href="#folder">Files</a>
            <a href="#scope">What it covers</a>
            <a href={terms.href} download={terms.fileName}>Terms of business (PDF)</a>
            <a href={DOCX_HREF} download={DOCX_NAME}>Terms of business (Word)</a>
            <a href={mailto('Client documents, Talent Tree')}>Contact us</a>
          </>
        )}
      />
    </div>
  );
}
