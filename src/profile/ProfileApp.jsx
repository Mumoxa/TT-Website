/* Talent Tree, public company profile at /profile.
   An interactive version of the Talent Tree company profile: the same facts the
   marketing site publishes (src/main.jsx), restructured as a chaptered profile a
   client can read, filter and print.

   Content rules followed here (AGENTS.md rule zero, no invented facts):
   - Every company claim below already exists on the public site (src/main.jsx).
   - Client identities stay anonymised by descriptor (docs/talent-tree-growth-strategy.md).
   - Long mandate leads are trimmed for presentation only; no fact is added or
     altered, and the site voice (single spacing, no Oxford comma) is preserved.

   Design: the public layer in src/public/public.css. profile.css reads the
   shared token names, which resolve to the public values inside `.pub`. */

import { useCallback, useEffect, useMemo, useState } from 'react';
import talentTreeLogo from '../../Talent Tree Logo 2026 (1).png';
import { PubArrow, PubFooter, PubHeader, PubLogo } from '../public/PublicChrome.jsx';
import './profile.css';

/* ── Constants ──────────────────────────────────────────────────────────── */

const EMAIL = 'hello@talenttree.co.za';
const mailto = (subject, body) =>
  `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;

const chapters = [
  ['who-we-are', 'Who we are'],
  ['numbers', 'In numbers'],
  ['services', 'What we do'],
  ['method', 'How we work'],
  ['mandates', 'Mandates'],
  ['why', 'Why us'],
  ['faq', 'FAQ'],
  ['contact', 'Contact'],
];

const coverFacts = [
  ['Established', '2013'],
  ['Home', 'South Africa'],
  ['Model', 'Headhunting only'],
  ['Focus', 'Niche skills and executive search'],
];

/* Anonymised descriptors drawn from the mandate book below: no names, no new claims. */
const clientDescriptors = [
  'a JSE-listed retail group',
  'a Nasdaq-listed payments technology company',
  'an international automotive manufacturer',
  'a historic financial conglomerate established in 1845',
  'a dual-listed fintech and IoT group',
  'an open medical scheme operating since 1968',
  'a food technology group with 110 years of heritage',
  'a heavy industry investment vehicle',
];

const services = [
  {
    title: 'Specialist search',
    summary: 'Direct headhunting for the scarce, in-demand skills your market fights over.',
    detail:
      'We work the brief through our own talent pools and networks rather than a job ad. You get a shortlist of people who were not looking, with the context behind why each of them took the call.',
  },
  {
    title: 'Executive search',
    summary: 'Discreet, relationship-led search for leadership and business-critical appointments.',
    detail:
      'Senior mandates are handled personally by specialists with more than ten years in executive search, with the confidentiality that leadership hiring demands on both sides of the table.',
  },
  {
    title: 'Market mapping',
    summary: 'A structured picture of where the talent actually sits before you commit.',
    detail:
      'Availability, competing employers, compensation reality and realistic timelines, mapped up front so the hiring decision is made on evidence rather than assumption.',
  },
  {
    title: 'Selective team builds',
    summary: 'Coordinated hiring when several connected roles have to land together.',
    detail:
      'Roles, sequencing and sourcing are scoped around the business outcome, so a team arrives in the right order instead of as a queue of unrelated vacancies.',
  },
];

const method = [
  [
    'Define the brief',
    'We start with the role, the business need and the decisions the hire has to unlock, rather than a job spec pasted into a portal.',
    'Week 0',
  ],
  [
    'Map the market',
    'We identify exactly where the relevant talent sits, who holds it and what it will take to move them.',
    'Early',
  ],
  [
    'Headhunt and position',
    'We approach the right people directly, tell your story properly and build genuine interest before a CV ever changes hands.',
    'Core',
  ],
  [
    'Close with confidence',
    'We stay in the detail through offer, resignation and counter-offer, so the person who said yes is the person who starts.',
    'Offer',
  ],
];

/* Mandate book, identical shape to the public site, with a filter facet added.
   Client identities remain anonymised by descriptor. Leads are the public-site
   leads, trimmed for presentation only. */
const mandates = [
  {
    number: '01',
    tier: 'Flagship',
    tag: 'Sole mandate',
    client: 'JSE-listed retail group',
    meta: 'Data & Analytics division',
    lead: 'Sole recruitment partner to the Data & Analytics division. Every analytics, engineering and data-leadership hire in that division runs through us.',
    focus: ['Data', 'Analytics', 'Engineering'],
    sector: 'Retail',
  },
  {
    number: '02',
    tier: 'Flagship',
    tag: 'Preferred partner',
    client: 'International automotive manufacturer',
    meta: 'Preferred niche-skills talent partner',
    lead: 'Called first when the skill is scarce and the deadline is real.',
    focus: ['Niche skills'],
    sector: 'Industrial',
  },
  {
    number: '03',
    tier: 'Flagship',
    tag: 'Dedicated partner',
    client: 'Nasdaq-listed payments technology giant',
    meta: 'Dedicated talent partner, South Africa',
    lead: 'Global engineering standards, hired out of the local market.',
    focus: ['Engineering', 'Payments'],
    sector: 'Technology',
  },
  {
    number: '04',
    tier: 'Mandate book',
    tag: 'Specialist talent partner',
    client: 'Historic JSE-listed financial conglomerate',
    meta: 'Cape Town · Established 1845',
    lead: 'Specialised talent acquisition partner to a historic JSE-listed financial conglomerate established in Cape Town in 1845, placing niche technical talent into the functions at the centre of the business.',
    focus: ['Actuarial', 'Pricing', 'Underwriting', 'Data Analytics'],
    sector: 'Financial services',
  },
  {
    number: '05',
    tier: 'Mandate book',
    tag: 'Specialist talent partner',
    client: 'Non-profit open medical scheme',
    meta: 'Self-administered · Operating since 1968',
    lead: 'Specialised talent acquisition consultant to one of South Africa’s oldest and most established self-administered, non-profit open medical schemes, placing elite technical talent across the core risk functions.',
    focus: ['Actuarial', 'Pricing', 'Underwriting', 'Data Analytics'],
    sector: 'Healthcare',
  },
  {
    number: '06',
    tier: 'Mandate book',
    tag: 'Specialist talent partner',
    client: 'Dual-listed global fintech and IoT group',
    meta: 'Dual-listed · Global footprint',
    lead: 'Specialised talent acquisition partner to a dual-listed global fintech and IoT powerhouse, scaling the specialist human capital behind its secure telemetry systems, cloud management suites and global transaction platforms.',
    focus: ['Secure telemetry', 'Cloud management', 'Transaction platforms'],
    sector: 'Technology',
  },
  {
    number: '07',
    tier: 'Mandate book',
    tag: 'Trusted talent partner',
    client: 'Big data, valuation and spatial analytics enterprise',
    meta: 'Established 2005 · South Africa',
    lead: 'Trusted talent acquisition partner to South Africa’s premier big data, valuation and spatial analytics enterprise, placing elite professionals in the teams behind the country’s most advanced predictive models.',
    focus: ['Data', 'Cloud AI', 'Analytics'],
    sector: 'Technology',
  },
  {
    number: '08',
    tier: 'Mandate book',
    tag: 'Trusted talent partner',
    client: 'Retail and value-based fintech platform',
    meta: 'Over 6,000 stores · Southern Africa',
    lead: 'The recruitment mandate behind Southern Africa’s largest retail and value-focused fintech platform, placing elite specialists across the teams that keep the transaction infrastructure moving.',
    focus: ['Data', 'Cloud AI', 'Analytics'],
    sector: 'Retail',
  },
  {
    number: '09',
    tier: 'Mandate book',
    tag: 'Trusted partner · Executive search',
    client: 'Group fintech and credit support division',
    meta: 'Division of a JSE-listed retail conglomerate',
    lead: 'Top-tier technical hires for the specialist fintech and credit support division of Southern Africa’s largest retail conglomerate, plus high-profile executive search for the overarching JSE-listed group holding structure.',
    focus: ['Data', 'Cloud AI', 'Analytics', 'Executive search'],
    sector: 'Financial services',
  },
  {
    number: '10',
    tier: 'Mandate book',
    tag: 'Trusted talent partner',
    client: 'Human performance and loyalty technology group',
    meta: 'Founded 1981 · Globally accredited',
    lead: 'Trusted talent acquisition partner to a globally accredited pioneer in human performance technology and corporate loyalty solutions, placing elite professionals across its IT and Finance teams.',
    focus: ['IT', 'Finance'],
    sector: 'Technology',
  },
  {
    number: '11',
    tier: 'Mandate book',
    tag: 'Trusted talent partner',
    client: 'Group logistics and supply chain division',
    meta: 'Division of a JSE-listed retail conglomerate',
    lead: 'Top-tier specialists for the centralised logistics and supply chain division of Southern Africa’s largest retail conglomerate, pushing its advanced digital supply chain journey forward.',
    focus: ['Transformation'],
    sector: 'Retail',
  },
  {
    number: '12',
    tier: 'Mandate book',
    tag: 'Trusted talent partner',
    client: 'African food ingredient and processing technology group',
    meta: 'Over 110 years of heritage · Multi-brand',
    lead: 'Critical recruitment mandates for a prominent multi-brand African food ingredient and processing technology powerhouse with over 110 years of heritage, placing elite professionals where technology and the production line meet.',
    focus: ['Data', 'Cloud AI', 'Analytics'],
    sector: 'Industrial',
  },
  {
    number: '13',
    tier: 'Mandate book',
    tag: 'Trusted talent partner',
    client: 'Heavy industry investment vehicle',
    meta: 'Newly incorporated · International backing',
    lead: 'The hiring agenda at a prominent, newly incorporated corporate investment vehicle backed by international technical partners, running critical mandates for its finance and management teams as the business is built around the acquisition.',
    focus: ['Finance', 'Management'],
    sector: 'Industrial',
  },
];

/* Data keeps the house separator; the page sets it as a comma. */
const plain = (text) => text.replace(/ · /g, ', ');

const mandateFilters = ['All', 'Flagship', 'Financial services', 'Technology', 'Retail', 'Industrial', 'Healthcare'];

const differentiators = [
  ['Our own databases, built over years', 'We do not rent lists or wait for applications. We have spent years building our own talent databases, and we network with them personally long before a brief exists.'],
  ['We approach people directly', 'Our approach reaches highly recommended, in-demand professionals who typically are not applying to roles but are open to the right conversation, from the right person.'],
  ['We tell the story of the role', 'We build interest, spark curiosity and position your opportunity so it creates real pull. The best candidates do not respond to vacancies; they respond to a story that fits where their career is going.'],
  ['An extension of your HR team', 'We represent your brand in the market with the same professionalism and discretion you would. Every approach, every conversation, every decline is handled as though it came from you.'],
  ['Proactive by design', 'We out-phone the competition. Proactive outreach, relentless follow-through and a bias to pick up the phone is why our mandates close when others stall.'],
];

/* Who Talent Tree works with, stated in Talent Tree's own voice. These are
   declarations of client relationships, not quotes from clients, so they are
   never set in quotation marks or attributed as client speech. Clients stay
   anonymised by descriptor. */
/* Wording matches the home page (src/main.jsx). */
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

const briefChecklist = [
  ['The skill', 'The scarce capability you need, in plain terms.'],
  ['The market', 'Where that capability sits, or where you suspect it does.'],
  ['The deadline', 'When the hire has to be contributing, not just signed.'],
];

/* ── Page ───────────────────────────────────────────────────────────────── */

export default function ProfileApp() {
  const [activeChapter, setActiveChapter] = useState('who-we-are');
  const [openService, setOpenService] = useState(0);
  const [activeStep, setActiveStep] = useState(0);
  const [mandateFilter, setMandateFilter] = useState('All');
  const [openFaq, setOpenFaq] = useState(0);
  const [copied, setCopied] = useState('');

  /* Page-level SEO for the SPA route: /profile is a public, indexable page. */
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Company Profile | Talent Tree, Niche Skills Recruitment and Executive Search';
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta ? meta.getAttribute('content') : null;
    if (meta) {
      meta.setAttribute(
        'content',
        'The Talent Tree company profile: a South African niche-skills recruitment and executive search firm established in 2013. Headhunting-only model, sole and preferred mandates with JSE- and Nasdaq-listed clients.'
      );
    }
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) meta.setAttribute('content', previousDescription);
    };
  }, []);

  /* Chapter scrollspy. */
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

  const visibleMandates = useMemo(() => {
    if (mandateFilter === 'All') return mandates;
    if (mandateFilter === 'Flagship') return mandates.filter((item) => item.tier === 'Flagship');
    return mandates.filter((item) => item.sector === mandateFilter);
  }, [mandateFilter]);

  const copyEmail = useCallback(async (address) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(address);
        setCopied(address);
        window.setTimeout(() => setCopied(''), 2400);
        return;
      }
      throw new Error('clipboard unavailable');
    } catch {
      setCopied('error');
      window.setTimeout(() => setCopied(''), 2400);
    }
  }, []);

  const onStepKeyDown = (event) => {
    const last = method.length - 1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveStep((index) => (index === last ? 0 : index + 1));
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveStep((index) => (index === 0 ? last : index - 1));
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActiveStep(0);
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActiveStep(last);
    }
  };

  const goStep = (direction) => {
    setActiveStep((index) => (index + direction + method.length) % method.length);
  };

  return (
    <div className="pub tp" id="profile-top">
      <a className="skip-link" href="#profile-main">Skip to profile content</a>

      <PubHeader
        logo={<PubLogo src={talentTreeLogo} sub="Company profile, 2026" />}
        label="Profile chapters"
        cta={<a className="pub-btn" href={mailto('Mandate enquiry, Talent Tree profile')}>Contact us</a>}
      >
        {chapters.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={activeChapter === id ? 'true' : undefined}>
            {label}
          </a>
        ))}
      </PubHeader>

      <main id="profile-main">
        {/* ── Cover ─────────────────────────────────────────────────────── */}
        <section className="tp-cover" aria-labelledby="profile-heading">
          <div className="pub-shell tp-cover-grid">
            <div className="tp-cover-main">
              <p className="pub-label tp-cover-kind">Talent Tree company profile</p>
              <h1 id="profile-heading" className="pub-display">Headhunted for niche skills and executive roles, never advertised.</h1>
              <p className="pub-lede">
                Talent Tree is a specialist recruitment and executive search firm, established in South
                Africa in 2013 and powered by industry specialists with more than ten years in
                niche-skills hiring. We headhunt the in-demand professionals who never answer job ads,
                and we position your opportunity so the right person takes the call.
              </p>
              <div className="tp-cover-actions">
                <a className="pub-btn" href={mailto('Mandate enquiry, Talent Tree profile')}>
                  Discuss a brief <PubArrow />
                </a>
                <button className="pub-btn pub-btn-line" type="button" onClick={() => window.print()}>
                  Print or save as PDF
                </button>
                <a className="pub-link pub-label" href="#mandates">Read the mandate book</a>
              </div>
            </div>

            <aside className="tp-cover-side" aria-label="Profile at a glance">
              <dl className="tp-cover-facts">
                {coverFacts.map(([term, value]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <nav className="tp-index" aria-label="Profile contents">
                <h2 className="pub-label">Contents</h2>
                <ol>
                  {chapters.map(([id, label]) => (
                    <li key={id}>
                      <a href={`#${id}`} aria-current={activeChapter === id ? 'true' : undefined}>{label}</a>
                    </li>
                  ))}
                </ol>
              </nav>
            </aside>
          </div>
          <div className="pub-shell">
            <p className="tp-cover-clients pub-small">
              Clients include {clientDescriptors.join(', ')}.
            </p>
          </div>
        </section>

        {/* ── Who we are ────────────────────────────────────────────────── */}
        <section className="tp-who pub-section" id="who-we-are" aria-labelledby="who-heading">
          <div className="pub-shell tp-split">
            <div>
              <h2 id="who-heading" className="pub-h2">Specialists in the markets you are hiring from</h2>
              <a className="pub-link pub-label tp-split-link" href={mailto('Introduction, Talent Tree profile')}>
                Start a conversation with us
              </a>
            </div>
            <div className="pub-prose">
              <p>
                Talent Tree was built on a simple conviction: the best people are rarely available,
                and never advertised. So we spent years building our own talent databases and
                networking them personally, so that when a brief lands we already know who to call.
              </p>
              <p>
                Clients treat us as an extension of their HR team. Candidates treat us as the people
                who make the next move possible. We build both relationships with discretion, market
                knowledge and a phone that never stops.
              </p>
              <blockquote className="tp-quote">
                <p>Specialist talent is found in relationships built long before the role exists.</p>
              </blockquote>
            </div>
          </div>
        </section>

        {/* ── In numbers: the facts, set as sentences ───────────────────── */}
        <section className="tp-numbers pub-blue" id="numbers" aria-labelledby="numbers-heading">
          <div className="pub-shell">
            <h2 id="numbers-heading" className="visually-hidden">Talent Tree in numbers</h2>
            <p className="tp-numbers-line">
              Established in <span className="pub-num">2013</span>, with more than ten years in
              niche-skills recruitment and executive search. We place no job ads: every hire is
              headhunted, through our own network and proprietary databases.
            </p>
          </div>
        </section>

        {/* ── Services ──────────────────────────────────────────────────── */}
        <section className="tp-services-section pub-section" id="services" aria-labelledby="services-heading">
          <div className="pub-shell tp-split">
            <div>
              <h2 id="services-heading" className="pub-h2">Four ways we put scarce skills in your business</h2>
              <p className="pub-small tp-hint">Open a service to see how the mandate runs.</p>
            </div>
            <div className="tp-services">
              {services.map((service, index) => {
                const expanded = openService === index;
                return (
                  <div className={expanded ? 'tp-service is-open' : 'tp-service'} key={service.title}>
                    <h3>
                      <button
                        type="button"
                        className="tp-service-toggle"
                        aria-expanded={expanded}
                        aria-controls={`tp-service-${index}`}
                        onClick={() => setOpenService(expanded ? -1 : index)}
                      >
                        <span className="tp-service-title">{service.title}</span>
                        <span className="tp-service-summary">{service.summary}</span>
                        <span className="tp-mark" aria-hidden="true" />
                      </button>
                    </h3>
                    <div className="tp-service-panel" id={`tp-service-${index}`} hidden={!expanded}>
                      <p>{service.detail}</p>
                      <a className="pub-link pub-label" href={mailto(`${service.title} enquiry, Talent Tree profile`)}>
                        Discuss {service.title.toLowerCase()}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Method ────────────────────────────────────────────────────── */}
        <section className="tp-method pub-section pub-grey" id="method" aria-labelledby="method-heading">
          <div className="pub-shell">
            <h2 id="method-heading" className="pub-h2">Brief to signed offer</h2>
            <p className="pub-small tp-hint">Four stages with one accountable thread. Choose a stage, or step through in order.</p>

            <div className="tp-stepper">
              <div className="tp-steps" role="tablist" aria-label="Mandate stages" onKeyDown={onStepKeyDown}>
                {method.map(([title], index) => (
                  <button
                    key={title}
                    type="button"
                    role="tab"
                    id={`tp-step-tab-${index}`}
                    aria-selected={activeStep === index}
                    aria-controls={`tp-step-panel-${index}`}
                    tabIndex={activeStep === index ? 0 : -1}
                    className={activeStep === index ? 'is-active' : ''}
                    onClick={() => setActiveStep(index)}
                  >
                    <span className="tp-step-number pub-num">{index + 1}</span>
                    <span className="tp-step-title">{title}</span>
                  </button>
                ))}
              </div>

              {method.map(([title, text, phase], index) => (
                <div
                  key={title}
                  role="tabpanel"
                  id={`tp-step-panel-${index}`}
                  aria-labelledby={`tp-step-tab-${index}`}
                  className="tp-step-panel"
                  hidden={activeStep !== index}
                >
                  <p className="pub-label tp-step-phase">{phase}</p>
                  <h3 className="pub-h2">{title}</h3>
                  <p className="pub-prose">{text}</p>
                  <div className="tp-step-nav">
                    <button type="button" className="pub-btn pub-btn-line" onClick={() => goStep(-1)}>Previous stage</button>
                    <span className="pub-small">Stage {index + 1} of {method.length}</span>
                    <button type="button" className="pub-btn pub-btn-line" onClick={() => goStep(1)}>Next stage</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Mandates ──────────────────────────────────────────────────── */}
        <section className="tp-mandates pub-section" id="mandates" aria-labelledby="mandates-heading">
          <div className="pub-shell">
            <div className="tp-split tp-mandates-head">
              <h2 id="mandates-heading" className="pub-h2">The mandate book</h2>
              <p className="pub-prose">
                Each entry is a mandate a company gave to one partner. Client names are confidential,
                so each client is described rather than named. Filter the book by tier or sector.
              </p>
            </div>

            <div className="tp-filters" role="group" aria-label="Filter mandates">
              {mandateFilters.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  className={mandateFilter === filter ? 'tp-filter is-active' : 'tp-filter'}
                  aria-pressed={mandateFilter === filter}
                  onClick={() => setMandateFilter(filter)}
                >
                  {filter}
                </button>
              ))}
            </div>

            <p className="tp-filter-count pub-small" role="status">
              Showing {visibleMandates.length} of {mandates.length} mandates
              {mandateFilter !== 'All' ? `: ${mandateFilter}` : ''}
            </p>

            <table className="pub-register tp-register">
              <caption className="visually-hidden">Mandates: client, standing and focus</caption>
              <thead>
                <tr><th scope="col">No.</th><th scope="col">Client</th><th scope="col">Standing</th><th scope="col">Focus</th></tr>
              </thead>
              <tbody>
                {visibleMandates.map((item) => (
                  <tr key={item.number} className={item.tier === 'Flagship' ? 'is-flagship' : undefined}>
                    <td className="tp-reg-no pub-num">{item.number}</td>
                    <td className="tp-reg-client">
                      <h3 className="pub-label">{item.client}</h3>
                      <p className="pub-small">{plain(item.meta)}</p>
                      <p className="tp-reg-lead">{item.lead}</p>
                    </td>
                    <td className="tp-reg-standing">{plain(item.tag)}{item.tier === 'Flagship' ? <span className="pub-small"> Flagship</span> : null}</td>
                    <td className="tp-reg-focus">{item.focus.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="tp-tail pub-prose">
              Alongside these mandates we hold an extensive client book across the SMME market, valued
              blue-chip companies, and scaling startups we grow with from first hire to first hundred.{' '}
              <a className="pub-link" href={mailto('Reference request, Talent Tree profile')}>
                Ask us for references
              </a>
              .
            </p>
          </div>
        </section>

        {/* ── Why us ────────────────────────────────────────────────────── */}
        <section className="tp-why-section pub-section pub-grey" id="why" aria-labelledby="why-heading">
          <div className="pub-shell">
            <div className="tp-split">
              <div>
                <h2 id="why-heading" className="pub-h2">Why clients brief us instead of advertising</h2>
              </div>
              <dl className="tp-why-list">
                {differentiators.map(([title, text]) => (
                  <div className="tp-why" key={title}>
                    <dt className="pub-h3">{title}</dt>
                    <dd className="pub-prose">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="tp-client-roll">
              <h3 className="pub-h3">Clients we represent</h3>
              <p className="pub-small">Client names stay confidential, so each is described by sector, with the person we work alongside.</p>
              <ul className="tp-client-roll-list">
                {clientStatements.map(({ client, contact, text }) => (
                  <li key={client}>
                    <h4>{client}</h4>
                    <p className="pub-small">Working alongside the {contact}</p>
                    <p className="tp-client-roll-text">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────────────── */}
        <section className="tp-faq pub-section" id="faq" aria-labelledby="faq-heading">
          <div className="pub-shell tp-split">
            <div>
              <h2 id="faq-heading" className="pub-h2">Straight answers before you brief us</h2>
              <p className="tp-faq-aside pub-prose">
                Something not answered here?{' '}
                <a className="pub-link" href={mailto('Question, Talent Tree profile')}>Ask us directly</a>.
              </p>
            </div>
            <div className="tp-faq-list">
              {faqs.map(([question, answer], index) => {
                const expanded = openFaq === index;
                return (
                  <div className="tp-faq-item" key={question}>
                    <h3>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={`tp-faq-${index}`}
                        onClick={() => setOpenFaq(expanded ? -1 : index)}
                      >
                        <span>{question}</span>
                        <span className="tp-mark" aria-hidden="true" />
                      </button>
                    </h3>
                    <div className="tp-faq-panel pub-prose" id={`tp-faq-${index}`} hidden={!expanded}>
                      <p>{answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Contact ───────────────────────────────────────────────────── */}
        <section className="tp-contact pub-section pub-blue" id="contact" aria-labelledby="contact-heading">
          <div className="pub-shell tp-contact-grid">
            <div className="tp-contact-main">
              <h2 id="contact-heading" className="pub-display">Tell us the role nobody can fill.</h2>
              <p className="pub-lede">
                Share the skill, the market and the deadline. We will tell you honestly whether we can
                reach the people you need, and what it will cost.
              </p>
              <a className="email-link tp-email" href={mailto('Mandate enquiry, Talent Tree profile')}>{EMAIL}</a>
              <div className="tp-contact-actions">
                <a className="pub-btn" href={mailto('Mandate enquiry, Talent Tree profile')}>
                  Email us about a brief <PubArrow />
                </a>
                <button className="pub-btn pub-btn-line" type="button" onClick={() => copyEmail(EMAIL)}>
                  {copied === EMAIL ? 'Address copied' : 'Copy address'}
                </button>
              </div>
              <p className="pub-status" role="status" aria-live="polite">
                {copied === 'error'
                  ? 'Copying is blocked in this browser. The address is on screen and the email links still work.'
                  : copied
                    ? `${copied} copied to your clipboard.`
                    : ''}
              </p>
            </div>

            <div className="tp-brief">
              <h3 className="pub-h3">What makes a good first brief</h3>
              <dl>
                {briefChecklist.map(([title, text]) => (
                  <div key={title}>
                    <dt>{title}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="pub-small">
                To read more first, see{' '}
                <a className="pub-link" href="/#clients">who we partner with</a> and{' '}
                <a className="pub-link" href="/#services">what we do</a> on the main site, or go
                to the <a className="pub-link" href="/#contact">main site contact section</a>.
              </p>
            </div>
          </div>
        </section>
      </main>

      <PubFooter
        about="Talent Tree Consulting is a niche-skills recruitment and executive search firm, established in South Africa in 2013."
        pageLabel="Profile chapters"
        pageLinks={chapters.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
      />
    </div>
  );
}
