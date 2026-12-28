import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/fraunces/latin-400.css';
import '@fontsource/fraunces/latin-400-italic.css';
import '@fontsource/fraunces/latin-500.css';
import talentTreeLogo from '../Talent Tree Logo 2026 (1).png';
import '@fontsource/schibsted-grotesk/latin-400.css';
import '@fontsource/schibsted-grotesk/latin-500.css';
import '@fontsource/schibsted-grotesk/latin-600.css';
import '@fontsource/schibsted-grotesk/latin-700.css';
import '@fontsource/source-serif-4/latin-400.css';
import '@fontsource/source-serif-4/latin-600.css';
import './styles.css';
import './landing.css';
import { PubArrow, PubLogo } from './public/PublicChrome.jsx';
import { LandingHeader, ExecutiveHero, ValueMetrics, PartnerBento, CapabilitiesSwitcher, CorePillars, DirectContact, LandingFooter } from './landing/ExecutiveSections.jsx';
import { usePinnedSteps, useStageMode, useWideScreen } from './landing/scroll.js';
import { HeroStage } from './landing/hero/HeroStage.jsx';

/* Route-level pages are loaded on demand so a candidate opening a secure offer
   link never downloads the marketing site or the internal CV/specs tooling.
   The heavy CV/specs libraries (docx, pdfjs, xlsx) stay out of every other page. */
const CvBuilda = lazy(() => import('./cv-builda/CvBuilda.jsx'));
const SpecsApp = lazy(() => import('./specs/SpecsApp.jsx'));
const OfferApp = lazy(() => import('./offers/OfferApp.jsx'));
const AdminApp = lazy(() => import('./offers/AdminApp.jsx'));
const ProfileApp = lazy(() => import('./profile/ProfileApp.jsx'));
const FinanceApp = lazy(() => import('./profile/finance/FinanceApp.jsx'));
const DownloadsApp = lazy(() => import('./downloads/DownloadsApp.jsx'));
// Talent Tree Assessments — lazy modules preserve the marketing site's bundle size.
const AssessmentCatalog = lazy(() => import('./assessments/AssessmentCatalog.jsx'));
const CandidateAssessment = lazy(() => import('./assessments/CandidateAssessment.jsx'));
const AssessmentAdmin = lazy(() => import('./assessments/AssessmentAdmin.jsx'));
const StaffSignIn = lazy(() => import('./staff/StaffSignIn.jsx'));

function RouteFallback() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'var(--paper)',
        color: 'var(--ink-deep)',
        fontFamily: 'var(--sans)',
      }}
    >
      <p style={{ margin: 0 }}>Loading…</p>
    </div>
  );
}

const withFallback = (element) => <Suspense fallback={<RouteFallback />}>{element}</Suspense>;

const flagships = [
  {
    number: '01',
    client: 'JSE-listed retail group',
    mandate: 'Sole recruitment partner to the Data & Analytics division',
    tag: 'Sole mandate',
    note: 'Every analytics, engineering and data-leadership hire in that division runs through us.',
  },
  {
    number: '02',
    client: 'International automotive manufacturer',
    mandate: 'Preferred niche-skills talent partner',
    tag: 'Preferred partner',
    note: 'Called first when the skill is scarce and the deadline is real.',
  },
  {
    number: '03',
    client: 'Nasdaq-listed payments technology giant',
    mandate: 'Dedicated talent partner, South Africa',
    tag: 'Dedicated partner',
    note: 'Global engineering standards, hired out of the local market.',
  },
];

/* The wider mandate book. Client identities stay anonymised by descriptor, in line with
   the rest of the site and docs/talent-tree-growth-strategy.md ("keep identities anonymous
   until clients approve attribution"). Sector, heritage and volume claims below are supplied
   by Talent Tree from its own mandates and need client sign-off before publication.
   Entry shape is deliberately identical for every card: number / tag / client / meta /
   lead / focus / note — so wording, emphasis and colour stay uniform across the section. */
const mandateBook = [
  {
    number: '04',
    tag: 'Specialist talent partner',
    client: 'Historic JSE-listed financial conglomerate',
    meta: 'Cape Town · Established 1845',
    lead: 'Retained as the specialised talent acquisition partner to a historic, JSE-listed financial conglomerate established in Cape Town in 1845. We lead high-impact recruitment mandates that place niche technical talent into the functions at the centre of the business.',
    focus: ['Actuarial', 'Pricing', 'Underwriting', 'Data Analytics'],
    note: 'Capability built for Africa’s oldest and most iconic premier financial services group.',
  },
  {
    number: '05',
    tag: 'Specialist talent partner',
    client: 'Non-profit open medical scheme',
    meta: 'Self-administered · Operating since 1968',
    lead: 'We partner with one of South Africa’s oldest and most established self-administered, non-profit open medical schemes as its specialised talent acquisition consultant, leading high-impact mandates that place elite technical talent across the core risk functions.',
    focus: ['Actuarial', 'Pricing', 'Underwriting', 'Data Analytics'],
    note: 'Risk and sustainability frameworks shaped for a scheme covering over 250,000 lives.',
  },
  {
    number: '06',
    tag: 'Specialist talent partner',
    client: 'Dual-listed global fintech and IoT group',
    meta: 'Dual-listed · Global footprint',
    lead: 'Embedded as the specialised talent acquisition partner to a dual-listed global fintech and IoT powerhouse. Our mandates scale the specialist human capital driving its secure telemetry systems, cloud management suites and global transaction platforms.',
    focus: ['Secure telemetry', 'Cloud management', 'Transaction platforms'],
    note: 'The group famously known for dominating the unattended retail and cashless payment sector since 2005.',
  },
  {
    number: '07',
    tag: 'Trusted talent partner',
    client: 'Big data, valuation and spatial analytics enterprise',
    meta: 'Established 2005 · South Africa',
    lead: 'Serving as trusted talent acquisition partner to South Africa’s premier big data, valuation and spatial analytics enterprise. We lead high-impact recruitment mandates that source elite professionals for the teams behind the country’s most advanced predictive models.',
    focus: ['Data', 'Cloud AI', 'Analytics'],
    note: 'Modelling that drives decisions across the property, automotive and business intelligence sectors.',
  },
  {
    number: '08',
    tag: 'Trusted talent partner',
    client: 'Retail and value-based fintech platform',
    meta: 'Over 6,000 stores · Southern Africa',
    lead: 'The recruitment mandate behind Southern Africa’s largest retail and value-focused fintech platform. We place elite specialists across the teams that keep the transaction infrastructure moving.',
    focus: ['Data', 'Cloud AI', 'Analytics'],
    note: 'Infrastructure carrying more than 2 billion consumer transactions every year.',
  },
  {
    number: '09',
    tag: 'Trusted partner · Executive search',
    client: 'Group fintech and credit support division',
    meta: 'Division of a JSE-listed retail conglomerate',
    lead: 'Trusted by the highly specialised fintech and credit support division of Southern Africa’s largest retail conglomerate for top-tier technical hires. The same standing carries upward: high-profile executive search mandates for the overarching JSE-listed group holding structure.',
    focus: ['Data', 'Cloud AI', 'Analytics', 'Executive search'],
    note: 'Centralised tech systems, transactional scoring models and strategic data infrastructure behind two of the country’s most prominent consumer lending and retail store card brands, plus future-ready C-suite appointments.',
  },
  {
    number: '10',
    tag: 'Trusted talent partner',
    client: 'Human performance and loyalty technology group',
    meta: 'Founded 1981 · Globally accredited',
    lead: 'Working as the trusted talent acquisition partner to a globally accredited pioneer in human performance technology and corporate loyalty solutions, we place elite professionals across its IT and Finance teams.',
    focus: ['IT', 'Finance'],
    note: 'Proprietary platforms processing over 20 million behavioural and reward transactions every single day.',
  },
  {
    number: '11',
    tag: 'Trusted talent partner',
    client: 'Group logistics and supply chain division',
    meta: 'Division of a JSE-listed retail conglomerate',
    lead: 'Assigned to the centralised logistics and supply chain division of Southern Africa’s largest retail conglomerate, we source top-tier specialists who push its advanced digital supply chain journey forward.',
    focus: ['Transformation'],
    note: 'Predictive distribution centre operations and proprietary network optimisation algorithms.',
  },
  {
    number: '12',
    tag: 'Trusted talent partner',
    client: 'African food ingredient and processing technology group',
    meta: 'Over 110 years of heritage · Multi-brand',
    lead: 'Critical recruitment mandates for a prominent, multi-brand African food ingredient and processing technology powerhouse with over 110 years of heritage. We place elite professionals where the technology and the production line meet.',
    focus: ['Data', 'Cloud AI', 'Analytics'],
    note: 'Tech architecture behind advanced food manufacturing facilities, smart logistics grids and modern Centres of Excellence.',
  },
  {
    number: '13',
    tag: 'Trusted talent partner',
    client: 'Heavy industry investment vehicle',
    meta: 'Newly incorporated · International backing',
    lead: 'Tasked with the hiring agenda at a prominent, newly incorporated corporate investment vehicle backed by international technical partners. We lead critical mandates for its finance and management teams as the business is built around the acquisition.',
    focus: ['Finance', 'Management'],
    note: 'Supporting a historic JSE-announced R215 million carve-out: nine quarry and ready-mix concrete plants acquired from a major listed mining group to build a newly independent heavy industry giant.',
  },
];

const stats = [
  { value: 2013, suffix: '', label: 'Established' },
  { value: 10, suffix: '+', label: 'Years in niche-skills recruitment and executive search' },
  { value: 0, suffix: '', label: 'Job ads placed: every hire is headhunted' },
  { value: 100, suffix: '%', label: 'Driven by our own network and proprietary databases' },
];

const services = [
  {
    title: 'Specialist search',
    summary: 'Direct headhunting for the scarce, in-demand skills your market fights over.',
    detail: 'We work the brief through our own talent pools and networks rather than a job ad. You get a shortlist of people who were not looking, with the context behind why each of them took the call.',
  },
  {
    title: 'Executive search',
    summary: 'Discreet, relationship-led search for leadership and business-critical appointments.',
    detail: 'Senior mandates are handled personally by specialists with more than ten years in executive search, with the confidentiality that leadership hiring demands on both sides of the table.',
  },
  {
    title: 'Market mapping',
    summary: 'A structured picture of where the talent actually sits before you commit.',
    detail: 'Availability, competing employers, compensation reality and realistic timelines, mapped up front so the hiring decision is made on evidence rather than assumption.',
  },
  {
    title: 'Selective team builds',
    summary: 'Coordinated hiring when several connected roles have to land together.',
    detail: 'Roles, sequencing and sourcing are scoped around the business outcome, so a team arrives in the right order instead of as a queue of unrelated vacancies.',
  },
];

const differentiators = [
  ['01', 'Proprietary databases, built over years', 'We do not rent lists or wait for applications. We have spent years building our own talent databases, and we network with them personally long before a brief exists.'],
  ['02', 'Headhunting, not advertising', 'Our approach reaches highly recommended, in-demand professionals who typically are not applying to roles but are open to the right conversation, from the right person.'],
  ['03', 'Storytellers, not CV-forwarders', 'We build interest, spark curiosity and position your opportunity so it creates real pull. The best candidates do not respond to vacancies; they respond to a story that fits where their career is going.'],
  ['04', 'An extension of your HR team', 'We represent your brand in the market with the same professionalism and discretion you would. Every approach, every conversation, every decline is handled as though it came from you.'],
  ['05', 'Ultra-proactive by design', 'We out-phone the competition. Proactive outreach, relentless follow-through and a bias to pick up the phone is why our mandates close when others stall.'],
  ['06', 'Cost-effective on mission-critical talent', 'Our model is deliberately cost-effective while delivering the mission-critical people traditional methods miss entirely.'],
];

const approach = [
  ['01', 'Define the brief', 'We start with the role, the business need and the decisions the hire has to unlock, rather than a job spec pasted into a portal.'],
  ['02', 'Map the market', 'We identify exactly where the relevant talent sits, who holds it and what it will take to move them.'],
  ['03', 'Headhunt and position', 'We approach the right people directly, tell your story properly and build genuine interest before a CV ever changes hands.'],
  ['04', 'Close with confidence', 'We stay in the detail through offer, resignation and counter-offer, so the person who said yes is the person who starts.'],
];

/* Who Talent Tree works with, stated in Talent Tree's own voice. These are
   declarations of client relationships, not quotes from clients, so they are
   never set in quotation marks or attributed as client speech. Clients stay
   anonymised by descriptor. */
const clientStatements = [
  {
    client: 'JSE-listed retail group',
    contact: 'Head of Data & Analytics',
    text: 'We put people in front of the team that it could never have reached on its own, and every one of them is ready to have the conversation.',
  },
  {
    client: 'Nasdaq-listed payments technology company',
    contact: 'Talent Acquisition Lead',
    text: 'We represent the business in the market the way it would represent itself: discreetly, professionally and proactively.',
  },
  {
    client: 'Scaling technology startup',
    contact: 'Founder',
    text: 'We understood the skill, the market and the money early, and the people we placed are still the backbone of the team.',
  },
];

const faqs = [
  ['Why do you not use job ads or bought-in databases?', 'Because the people worth hiring are not answering them. Our model runs on proprietary databases we have built over years and networks we work every day, which is how we reach professionals before they ever start looking.'],
  ['What kind of hiring does Talent Tree focus on?', 'Niche-skills recruitment and executive search: the roles where the skill is scarce, the market is small and getting it wrong is expensive.'],
  ['How do you protect our brand while you are in the market?', 'We work as an extension of your HR team. Approaches are made with the professionalism and discretion you would use yourself, and your opportunity is positioned rather than broadcast.'],
  ['Can we discuss a role before the brief is final?', 'Yes, and it is usually the better starting point. An early conversation clarifies the role, the market reality and what information is still missing.'],
  ['Does Talent Tree work from South Africa?', 'Yes. Established in 2013 and operating from South Africa, working with local and international clients.'],
];


/* The hero tree's labelled branch tips (real buttons). Top to bottom: the four
   capabilities, the four sectors, then the brief. Every label is a shortcut
   to something already on the page. */
const stageTiles = [
  { label: 'Specialist search', action: { capability: 0 } },
  { label: 'Executive search', action: { capability: 1 } },
  { label: 'Market mapping', action: { capability: 2 } },
  { label: 'Selective team builds', action: { capability: 3 } },
  { label: 'JSE and global financial institutions', action: { mandate: 'client-mandate-04' } },
  { label: 'Dual-listed fintech and IoT', action: { mandate: 'client-mandate-06' } },
  { label: 'Predictive AI and analytics', action: { mandate: 'client-mandate-07' } },
  { label: 'Niche executive mandates', action: { mandate: 'client-mandate-09' } },
  { label: 'Brief a mandate', action: { anchor: 'contact' } },
];

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function Logo() {
  return <PubLogo src={talentTreeLogo} href="#top" sub="Executive search" />;
}

function FAQItem({ item, index, openFaq, setOpenFaq }) {
  const expanded = openFaq === index;
  const panelId = `faq-panel-${index}`;
  return (
    <div className={expanded ? 'faq-item is-active' : 'faq-item'}>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setOpenFaq(expanded ? -1 : index)}
        >
          <span>{item[0]}</span>
          <span className="toggle-mark" aria-hidden="true" />
        </button>
      </h3>
      <div id={panelId} className="faq-panel pub-prose" hidden={!expanded}>
        <p>{item[1]}</p>
      </div>
    </div>
  );
}

/* Data keeps the house separator; the page sets it as a comma. */
const plain = (text) => text.replace(/ · /g, ', ');

/* One row of the mandate register. Flagships and the wider book share it. */
function MandateRow({ item, standing, lead, note, focus }) {
  return (
    <tr id={`client-mandate-${item.number}`} tabIndex={-1} className="mandate">
      <td className="mandate-no pub-num">{item.number}</td>
      <td className="mandate-client">
        <h3 className="pub-label">{item.client}</h3>
        {item.meta ? <p className="pub-small">{plain(item.meta)}</p> : null}
        <p className="mandate-lead">{lead}</p>
        {note ? <p className="pub-small mandate-note">{note}</p> : null}
      </td>
      <td className="mandate-standing">{plain(standing)}</td>
      <td className="mandate-focus">{focus}</td>
    </tr>
  );
}

function App() {
  /* Wide screens get the hero tree. With motion allowed too, the method
     section is the page's one pinned moment: scroll steps through 1-4. */
  const wide = useWideScreen();
  const stage = useStageMode();
  const approachRef = useRef(null);
  const [chosenStep, setChosenStep] = useState(0);
  const [pinnedStep, goToStep] = usePinnedSteps(approachRef, approach.length, stage);
  const activeStep = stage ? pinnedStep : chosenStep;
  const setActiveStep = (index) => (stage ? goToStep(index) : setChosenStep(index));
  const [openFaq, setOpenFaq] = useState(0);
  const [mandatesOpen, setMandatesOpen] = useState(false);

  const exploreMandate = (id) => {
    setMandatesOpen(true);
    requestAnimationFrame(() => {
      const row = document.getElementById(id);
      if (!row) return;
      row.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth', block: 'center' });
      row.focus({ preventScroll: true });
    });
  };

  const onTileAction = (action) => {
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (action.capability !== undefined) {
      const tab = document.getElementById(`capability-tab-${action.capability}`);
      tab?.click();
      document.getElementById('services')?.scrollIntoView({ behavior, block: 'start' });
      /* Keyboard focus follows the view, so Tab continues from the chosen tab. */
      tab?.focus({ preventScroll: true });
    }
    else if (action.mandate) exploreMandate(action.mandate);
    else if (action.anchor) {
      const target = document.getElementById(action.anchor);
      target?.scrollIntoView({ behavior, block: 'start' });
      if (target) {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    }
  };

  return (
    <div className={`pub app executive${stage ? ' tt-stage-mode' : ''}`} id="top">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <LandingHeader logo={<Logo />} />
      <main id="main-content">
        <ExecutiveHero visual={<HeroStage enabled={wide} tiles={stageTiles} onTileAction={onTileAction} />} />
        <ValueMetrics stats={stats} />
        <PartnerBento onExplore={exploreMandate} />

        <section className="clients" id="mandate-book" aria-labelledby="clients-heading">
          <div className="pub-shell">
            <details
              className="ex-mandate-disclosure"
              open={mandatesOpen}
              onToggle={(event) => setMandatesOpen(event.currentTarget.open)}
            >
              <summary>
                <span className="pub-h3">The full mandate book</span>
                <span className="pub-label">{flagships.length + mandateBook.length} mandates <span className="toggle-mark" aria-hidden="true" /></span>
              </summary>
              <div className="ex-ledger-content">
                <div className="mandate-book-head">
                  <h2 id="clients-heading" className="pub-h2">The mandate book</h2>
                  <p className="pub-prose">The specialist and executive search mandates we run across financial services, health, fintech, data, logistics, food manufacturing and heavy industry. Client names are confidential, so each client is described rather than named.</p>
                </div>

                <table className="pub-register mandate-register">
                  <caption className="visually-hidden">Talent Tree mandates: client, standing and focus</caption>
                  <thead>
                    <tr><th scope="col">No.</th><th scope="col">Client</th><th scope="col">Standing</th><th scope="col">Focus</th></tr>
                  </thead>
                  <tbody>
                    {flagships.map((item) => (
                      <MandateRow key={item.number} item={item} standing={item.tag} lead={item.mandate} note={item.note} focus="Niche skills" />
                    ))}
                    {mandateBook.map((item) => (
                      <MandateRow key={item.number} item={item} standing={item.tag} lead={item.lead} note={item.note} focus={item.focus.join(', ')} />
                    ))}
                  </tbody>
                </table>

                <p className="clients-tail pub-prose">Alongside these mandates we hold an extensive client book across the SMME market, valued blue-chip companies, and scaling startups we grow with from first hire to first hundred.</p>
              </div>
            </details>
            <p className="ex-market-list pub-small">Markets we work with: JSE-listed retail, Nasdaq-listed payments, international automotive, blue-chip enterprise, scaling startups and the SMME market.</p>
          </div>
        </section>

        <CapabilitiesSwitcher services={services} />

        <section
          ref={approachRef}
          className={`approach${stage ? ' is-pinned' : ''}`}
          id="approach"
          style={{ '--steps': approach.length }}
          aria-labelledby="approach-heading"
        >
          <div className="ex-pin">
            <div className="pub-shell method-layout">
              <div>
                <h2 id="approach-heading" className="pub-h2">Brief to signed offer</h2>
                <ol className="approach-list">
                  {approach.map(([number, title], index) => (
                    <li key={number}>
                      <button
                        type="button"
                        id={`method-step-${index}`}
                        className={activeStep === index ? 'method-step is-active' : 'method-step'}
                        aria-pressed={activeStep === index}
                        aria-controls={`method-panel-${index}`}
                        onClick={() => setActiveStep(index)}
                      >
                        <span className="step-digit pub-num" aria-hidden="true">{index + 1}</span>
                        <span>{title}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="method-detail">
                {approach.map(([number, title, text], index) => (
                  <div
                    id={`method-panel-${index}`}
                    key={number}
                    role="region"
                    aria-labelledby={`method-step-${index}`}
                    hidden={activeStep !== index}
                  >
                    <h3 className="pub-h2">{title}</h3>
                    <p className="pub-prose">{text}</p>
                    <p className="pub-small">Step {index + 1} of {approach.length}</p>
                    <a className="pub-btn" href="#contact">Discuss a brief <PubArrow /></a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <CorePillars differentiators={differentiators} />

        <section className="candidates pub-section pub-grey" id="candidates" aria-labelledby="candidates-heading">
          <div className="pub-shell candidates-grid">
            <h2 id="candidates-heading" className="pub-display">Best of breed people deserve a specialist.</h2>
            <div className="pub-prose">
              <p>The professionals we place are not job hunting. They are building careers, and they rely on us as specialists in their industry to know which move is the right one, and when.</p>
              <p>We know your market, the companies worth your time and the ones that are not. Every conversation is confidential, and nothing moves without your say-so.</p>
              <p><a className="pub-btn pub-btn-line" href="mailto:hello@talenttree.co.za">Start a confidential conversation <PubArrow /></a></p>
            </div>
          </div>
        </section>

        <section className="about pub-section" id="about" aria-labelledby="about-heading">
          <div className="pub-shell about-grid">
            <div className="about-copy">
              <p className="ex-about-position pub-label">Your next hire is already working somewhere else.</p>
              <h2 id="about-heading" className="pub-h2">Specialists in the markets you are hiring from</h2>
              <div className="pub-prose">
                <p>Talent Tree is a specialist recruitment and executive search firm, established in South Africa in 2013 and powered by industry specialists with more than ten years in niche-skills hiring.</p>
                <p>Talent Tree was built on a simple conviction: the best people are rarely available, and never advertised. So we spent years building our own talent databases and networking them personally, so that when a brief lands we already know who to call.</p>
                <p>Clients treat us as an extension of their HR team. Candidates treat us as the people who make the next move possible. We build both relationships with discretion, market knowledge and a phone that never stops.</p>
              </div>
            </div>
            <aside className="about-aside" aria-label="Talent Tree facts">
              <blockquote className="pull-quote">
                <p>Specialist talent is found in relationships built long before the role exists.</p>
              </blockquote>
              <dl className="about-facts">
                <div className="fact-row"><dt>Established</dt><dd className="pub-num">2013</dd></div>
                <div className="fact-row"><dt>Operating from</dt><dd>South Africa</dd></div>
                <div className="fact-row"><dt>Experience</dt><dd>More than ten years in niche-skills recruitment and executive search</dd></div>
              </dl>
              <a className="pub-link pub-label" href="#contact">Start a conversation</a>
            </aside>
          </div>
        </section>

        <section className="client-roll pub-section" id="clients-we-represent" aria-labelledby="client-roll-heading">
          <div className="pub-shell client-roll-grid">
            <div>
              <h2 id="client-roll-heading" className="pub-h2">Clients we represent</h2>
              <p className="client-roll-intro pub-prose">
                Client names stay confidential, so each is described by sector, with the person we work alongside.
              </p>
            </div>
            <ul className="client-roll-list">
              {clientStatements.map(({ client, contact, text }) => (
                <li className="client-roll-item" key={client}>
                  <h3 className="pub-h3">{client}</h3>
                  <p className="pub-small">Working alongside the {contact}</p>
                  <p className="client-roll-text">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="faq pub-section pub-grey" id="faq" aria-labelledby="faq-heading">
          <div className="pub-shell faq-grid">
            <div>
              <h2 id="faq-heading" className="pub-h2">Straight answers before you brief us</h2>
              <p className="faq-contact pub-prose">Something else? Email <a className="pub-link" href="mailto:hello@talenttree.co.za">hello@talenttree.co.za</a>.</p>
            </div>
            <div className="faq-list">
              {faqs.map((item, index) => (
                <FAQItem key={item[0]} item={item} index={index} openFaq={openFaq} setOpenFaq={setOpenFaq} />
              ))}
            </div>
          </div>
        </section>

        <DirectContact />
      </main>
      <LandingFooter />
    </div>
  );
}

/* Path-based routing without a router library.
   Trailing slashes are stripped so /cv-builda and /cv-builda/ are the same page.
   /profile is the public, interactive company profile.
   /profile/finance is the public Accounting & Finance search capability profile.
   /downloads is the public client document library (terms of business PDF).
   /specs is the internal job brief sanitizer.
   /offer/1 is the public offer-page preview.
   /offer/<secure-token> is the confidential employment offer delivery flow.
   /admin/offers is the internal offer-creation tool.
   /staff is staff sign-in (emailed code); it opens /admin/assessments and /admin/offers. */
function Root() {
  const path = window.location.pathname.replace(/\/+$/, '');
  /* /profiles/... is a common mistyping of the canonical singular /profile/...
     public/_redirects handles it at the edge; this is the in-app safety net for
     client-side navigation, where no server redirect runs. */
  if (path === '/profiles/finance') return withFallback(<FinanceApp />);
  if (path === '/profiles') return withFallback(<ProfileApp />);
  if (path === '/profile/finance') return withFallback(<FinanceApp />);
  if (path === '/profile') return withFallback(<ProfileApp />);
  if (path === '/downloads') return withFallback(<DownloadsApp />);
  if (path === '/assessments') return withFallback(<AssessmentCatalog />);
  if (path.startsWith('/assessments/')) return withFallback(<AssessmentCatalog slug={path.slice('/assessments/'.length)} />);
  if (path === '/assessment' || path.startsWith('/assessment/')) return withFallback(<CandidateAssessment />);
  // Staff sign-in (emailed code, @talenttree.co.za) for both internal tools.
  if (path === '/staff') return withFallback(<StaffSignIn />);
  // Must precede existing generic /admin catchall.
  if (path === '/admin/assessments') return withFallback(<AssessmentAdmin />);
  if (path === '/cv-builda') return withFallback(<CvBuilda />);
  if (path === '/specs') return withFallback(<SpecsApp />);
  if (path === '/offer/1') return withFallback(<OfferApp token="1" preview />);
  if (path === '/offer' || path.startsWith('/offer/')) {
    const token = path.slice('/offer/'.length);
    return withFallback(<OfferApp token={token} />);
  }
  if (path === '/admin' || path.startsWith('/admin')) {
    return withFallback(<AdminApp />);
  }
  return <App />;
}

createRoot(document.getElementById('root')).render(<Root />);
