/* Talent Tree — Accounting & Finance Search capability profile.
   Public route: /profile/finance  (talenttree.co.za/profile/finance)
   -----------------------------------------------------------------------
   Content rule (AGENTS.md rule zero): every claim rendered below is taken
   verbatim, or condensed without addition, from the Accounting & Finance
   capability copy supplied by Talent Tree. No statistic, client, date,
   designation or role has been invented here.

   Client names on this page ARE published deliberately: the supplied
   capability content names them as track record. Each is represented by
   the organisation's real logo, served from public/logos/ (see ./logos.js)
   and rendered on a uniform white tile — the one ground every trademark
   stays legible on. One professional-body asset (CIMA) is quarantined as a
   typographic tile until a clean file is supplied; see logos.js.

   Design: the public layer in src/public/public.css. finance.css reads the
   shared token names, which resolve to the public values inside `.pub`. */

import { useCallback, useEffect, useMemo, useState } from 'react';
import talentTreeLogo from '../../../Talent Tree Logo 2026 (1).png';
import { PubArrow, PubFooter, PubHeader, PubLogo } from '../../public/PublicChrome.jsx';
import { bodyLogos, clientLogos } from './logos.js';
import './finance.css';

/* ── Constants ──────────────────────────────────────────────────────────── */

const EMAIL = 'hello@talenttree.co.za';
const mailto = (subject) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;

const chapters = [
  ['approach', 'The difference'],
  ['since-2010', 'Since 2010'],
  ['pathways', 'Pathways'],
  ['method', 'Search method'],
  ['track-record', 'Track record'],
  ['disciplines', 'What we recruit'],
  ['hidden-market', 'Why it matters'],
  ['contact', 'Contact'],
];

const coverFacts = [
  ['Since', '2010', 'Specialist finance recruitment experience'],
  ['Market', 'South Africa', 'Accounting and finance search'],
  ['Method', 'Proactive search', 'Not advertise and wait'],
];

/* Professional accounting pathways — verbatim from the supplied content. */
const pathways = [
  {
    id: 'ca',
    logo: bodyLogos.saica,
    short: 'CA(SA)',
    name: 'Chartered Accountant South Africa',
    lead:
      'The CA(SA) designation represents professionals who have progressed through SAICA’s rigorous academic, practical training and professional assessment pathway.',
    rolesLabel: 'Our searches may target CA(SA) professionals for positions including',
    roles: [
      'Financial Manager',
      'Group Financial Manager',
      'Financial Controller',
      'Finance Business Partner',
      'Head of Finance',
      'Financial Director',
      'CFO',
      'Commercial Finance and senior leadership appointments',
    ],
  },
  {
    id: 'aga',
    logo: bodyLogos.saica,
    short: 'AGA(SA)',
    name: 'Associate General Accountant South Africa',
    lead:
      'AGA(SA) is SAICA’s mid-tier professional accounting designation and is particularly relevant to the market Talent Tree frequently recruits within.',
    rolesLabel: 'An important talent pool for',
    roles: ['Financial Accountant', 'Senior Accountant', 'Financial Manager', 'Related appointments'],
    tail:
      'AGA(SA) professionals can combine strong technical accounting capability with operational and management responsibility.',
  },
  {
    id: 'saipa',
    logo: bodyLogos.saipa,
    short: 'SAIPA',
    name: 'Professional Accountant (SA)',
    lead:
      'The Professional Accountant (SA) pathway provides another substantial pool of professionally trained accounting talent. These professionals can bring experience across financial reporting, management accounting, financial control, taxation, business advisory and operational finance.',
    rolesLabel: 'A particularly valuable search population for',
    roles: ['Senior Accountant', 'Group Accountant', 'Financial Manager', 'Financial Controller'],
    tail: 'Depending on the environment and experience required.',
  },
  {
    id: 'cima',
    /* QUARANTINED: public/logos/bodies/cima.png carries black edge bars and
       stray pure-red pixels, and its dark wordmark vanishes on ink — so the
       pathways render a typographic tile until Talent Tree supplies a clean
       asset. See the QA note in ./logos.js. */
    logo: null,
    wordmark: 'CIMA',
    short: 'CIMA / CGMA',
    name: 'Management Accounting',
    lead:
      'CIMA-trained and CGMA-qualified professionals provide a different but highly complementary talent pool. Their development has a strong management accounting, performance, commercial and strategic orientation.',
    rolesLabel: 'We consider CIMA talent particularly relevant to',
    roles: [
      'Management Accounting',
      'Cost Accounting',
      'FP&A',
      'Commercial Finance',
      'Finance Business Partnering',
      'Operational Finance',
      'Financial Analysis',
      'Performance Management',
      'Finance Leadership',
    ],
  },
  {
    id: 'acca',
    logo: bodyLogos.acca,
    short: 'ACCA',
    name: 'Internationally recognised pathway',
    lead:
      'ACCA provides an internationally recognised professional accounting pathway spanning financial accounting, management accounting, financial reporting, audit, taxation, financial management and ultimately strategic professional capability.',
    rolesLabel: 'Particularly relevant where',
    roles: [
      'Organisations operate internationally',
      'Broad technical finance capability is required',
      'Broad commercial finance capability is required',
    ],
  },
];

/* Our search approach — the six supplied steps. */
const method = [
  {
    title: 'Understand the requirement beyond the job title',
    lead: 'We establish what the person will actually need to deliver.',
    detail:
      'Reporting environment, operational complexity, team structure, systems, industry exposure, training, technical requirements, stakeholders, and the problems the appointment must solve.',
  },
  {
    title: 'Map the relevant talent market',
    lead: 'We identify where comparable finance capability is likely to exist.',
    detail:
      'Beyond obvious competitors: adjacent industries, comparable operating environments, and organisations with similar financial complexity.',
  },
  {
    title: 'Identify the individuals',
    lead: 'We research the market for professionals whose profiles indicate potential alignment.',
    detail:
      'Qualifications, career development, company exposure, responsibilities and progression are all read together before anyone is approached.',
  },
  {
    title: 'Approach passive talent directly',
    lead: 'Many of the strongest professionals we encounter are not actively applying for positions.',
    detail:
      'We approach them directly, introduce the opportunity and establish whether there is enough alignment to talk.',
  },
  {
    title: 'Qualify for fit',
    lead: 'Professional designation alone is never enough.',
    detail:
      'We assess the combination of qualification, training, technical capability, exposure, systems, leadership, commercial understanding, progression and motivation.',
    chips: [
      'Qualification',
      'Training',
      'Technical capability',
      'Industry exposure',
      'Systems',
      'Leadership',
      'Commercial understanding',
      'Career progression',
      'Motivation',
    ],
  },
  {
    title: 'Bring the market to the client',
    lead: 'We systematically identify and engage the relevant market.',
    detail: 'Instead of asking the client to choose from whoever happened to respond to an advert.',
  },
];

/* Proven finance search experience — named clients, as supplied. */
const clients = [
  {
    id: 'pepkor',
    logo: clientLogos.pepkor,
    name: 'Pepkor Group',
    sector: 'Retail',
    lead: 'Multiple accounting and finance appointments across the broader group.',
    roles: ['Accountants', 'Financial Managers', 'Financial Directors', 'Specialist finance appointments'],
  },
  {
    id: 'checkers',
    logo: clientLogos.checkers,
    name: 'Checkers Group',
    sector: 'Retail',
    lead: 'Finance recruitment across the group and its African operations.',
    roles: [
      'Accountants',
      'Financial Managers',
      'Finance professionals supporting complex multi-location and African operations',
    ],
  },
  {
    id: 'picknpay',
    logo: clientLogos.picknpay,
    name: 'Pick n Pay Group',
    sector: 'Retail',
    lead: 'Appointments across group and divisional finance.',
    roles: ['Financial Managers', 'Group Financial Managers', 'Senior finance professionals'],
  },
  {
    id: 'novus',
    logo: clientLogos.novus,
    name: 'Novus Holdings',
    sector: 'Manufacturing',
    lead: 'Appointments across accounting and group finance.',
    roles: ['Financial Managers', 'Group Financial Managers', 'Senior accounting and finance professionals'],
  },
  {
    id: 'supergroup',
    logo: clientLogos.supergroup,
    name: 'Super Group / Super Group Rent',
    sector: 'Logistics',
    lead: 'Appointments across commercial and operational finance.',
    roles: ['Financial Managers', 'Financial Analysts', 'Commercial and operational finance professionals'],
  },
  {
    id: 'fnb',
    logo: clientLogos.fnb,
    name: 'FNB',
    sector: 'Financial services',
    lead: 'Specialist accounting appointments inside a major banking group.',
    roles: ['Cost Accountants', 'Specialist accounting professionals'],
  },
  {
    id: 'nayax',
    logo: clientLogos.nayax,
    logoSecondary: clientLogos.otipetrosmart,
    name: 'Nayax / OTI PetroSmart',
    sector: 'Technology',
    lead:
      'Finance recruitment supporting OTI PetroSmart, subsequently acquired by international fintech group Nayax.',
    roles: ['Specialist accounting and finance appointments in a technology-led environment'],
  },
  {
    id: 'crownnational',
    logo: clientLogos.crownnational,
    name: 'Crown National',
    sector: 'Manufacturing',
    lead: 'Recruiting into operational, manufacturing and group finance environments.',
    roles: ['Financial Managers', 'Group Financial Managers'],
  },
  {
    id: 'oldmutual',
    logo: clientLogos.oldmutual,
    name: 'Old Mutual',
    sector: 'Financial services',
    lead: 'Finance appointments within a major South African financial services group.',
    roles: ['Financial Managers'],
  },
  {
    id: 'boschendal',
    logo: clientLogos.boschendal,
    name: 'Boschendal',
    sector: 'Agriculture & hospitality',
    lead: 'Finance appointments into a heritage farm, wine and hospitality environment.',
    roles: ['Financial Managers'],
  },
  {
    id: 'karoobioscience',
    logo: clientLogos.karoobioscience,
    /* Set from the brand's own lockup: letterspaced serif "KAROO" over a
       smaller "BIOSCIENCE". Used until the official asset is supplied. */
    wordmark: ['Karoo', 'Bioscience'],
    name: 'Karoo Bioscience',
    sector: 'Life sciences',
    lead: 'Finance appointments into a licensed, science-led production environment.',
    roles: ['Financial Managers'],
  },
  {
    id: 'nonprofit',
    logo: null,
    name: 'Nonprofit Sector',
    sector: 'Nonprofit',
    lead:
      'Searches where governance, stakeholder management and purpose demand a different leadership profile from corporate finance.',
    roles: ['Chief Financial Officers', 'Senior finance leadership'],
  },
];

const sectors = [
  'All',
  'Retail',
  'Manufacturing',
  'Logistics',
  'Financial services',
  'Technology',
  'Agriculture & hospitality',
  'Life sciences',
  'Nonprofit',
];

/* What we recruit. */
const disciplines = [
  {
    id: 'accounting',
    title: 'Accounting & Reporting',
    roles: [
      'Financial Accountant',
      'Senior Accountant',
      'Group Accountant',
      'Reporting Accountant',
      'Technical Accountant',
      'Group Reporting',
    ],
  },
  {
    id: 'management',
    title: 'Management & Operational Finance',
    roles: [
      'Management Accountant',
      'Cost Accountant',
      'Plant/Operational Accountant',
      'Financial Controller',
      'Financial Manager',
      'Group Financial Manager',
    ],
  },
  {
    id: 'commercial',
    title: 'Commercial Finance',
    roles: [
      'Financial Analyst',
      'Commercial Analyst',
      'Finance Business Partner',
      'FP&A',
      'Commercial Finance Manager',
      'Performance Management',
    ],
  },
  {
    id: 'leadership',
    title: 'Finance Leadership',
    roles: ['Head of Finance', 'Financial Director', 'Group Financial Director', 'CFO'],
  },
  {
    id: 'pools',
    title: 'Professional Talent Pools',
    roles: [
      'CA(SA)',
      'AGA(SA)',
      'SAICA-trained professionals',
      'SAIPA Professional Accountant (SA)',
      'SAIPA/SAICA articled professionals',
      'CIMA/CGMA',
      'ACCA',
      'Qualified and part-qualified professional accountants',
    ],
  },
];

/* Market evolution we have recruited through, since 2010. */
const evolution = [
  'Changing qualification structures',
  'New professional designations',
  'The growth of finance business partnering and commercial finance',
  'The increased importance of ERP and data capability',
  'The evolution of the modern finance function from primarily financial reporting into a much broader strategic and operational business partner',
];

const hiddenMarket = [
  'A high-performing Financial Manager who has spent six years building their career inside a competitor may never see your advertisement.',
  'A technically strong accountant completing a professional pathway may not consider themselves “on the market.”',
  'A future CFO may be performing exceptionally well one organisational level below the title being advertised.',
];

const research = [
  'Where does the required capability exist?',
  'Which companies develop it?',
  'Which professional accounting pathway best aligns with the requirement?',
  'Which adjacent industries produce transferable experience?',
  'Which professionals appear to be progressing?',
  'Who is likely to be accessible through conventional recruitment channels?',
];

/* ── Advertise-and-wait vs proactive search ─────────────────────────────── */
/* A factual comparison drawn only from the supplied capability copy. */

const compareRows = [
  ['Who it reaches', 'Only the people who happen to be looking', 'Maps where the required capability exists before approaching anyone'],
  ['Who it misses', 'Settled high-performers progressing inside competitors', 'Engages suitable professionals directly, whether they are looking or not'],
  ['What the client chooses from', 'Whoever happened to respond', 'People qualified across nine dimensions, from training to motivation'],
];

/* ── Page ───────────────────────────────────────────────────────────────── */

export default function FinanceApp() {
  const [activeChapter, setActiveChapter] = useState('approach');
  const [activePathway, setActivePathway] = useState('ca');
  const [activeStep, setActiveStep] = useState(0);
  const [sector, setSector] = useState('All');
  const [openClient, setOpenClient] = useState(null);
  const [copied, setCopied] = useState('');

  /* Page-level SEO for the SPA route. */
  useEffect(() => {
    const previousTitle = document.title;
    document.title =
      'Accounting and Finance Search | Talent Tree, Specialist Finance Recruitment, South Africa';
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta ? meta.getAttribute('content') : null;
    if (meta) {
      meta.setAttribute(
        'content',
        'Talent Tree accounting and finance search: specialist finance recruitment experience since 2010. Proactive search, market mapping and passive talent across CA(SA), AGA(SA), SAIPA, CIMA/CGMA and ACCA pathways in South Africa.'
      );
    }
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) meta.setAttribute('content', previousDescription);
    };
  }, []);

  /* Chapter scrollspy, coalesced to one update per animation frame. */
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const marker = window.innerHeight * 0.34;
      let current = chapters[0][0];
      chapters.forEach(([id]) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= marker) current = id;
      });
      setActiveChapter(current);
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const visibleClients = useMemo(
    () => (sector === 'All' ? clients : clients.filter((client) => client.sector === sector)),
    [sector]
  );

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

  const onPathwayKeyDown = (event) => {
    const ids = pathways.map((item) => item.id);
    const current = ids.indexOf(activePathway);
    const last = ids.length - 1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      setActivePathway(ids[current === last ? 0 : current + 1]);
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActivePathway(ids[current === 0 ? last : current - 1]);
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActivePathway(ids[0]);
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActivePathway(ids[last]);
    }
  };

  const pathway = pathways.find((item) => item.id === activePathway) || pathways[0];
  const step = method[activeStep];

  return (
    <div className="pub tf" id="finance-top">
      <a className="skip-link" href="#finance-main">Skip to capability content</a>

      <PubHeader
        logo={<PubLogo src={talentTreeLogo} sub="Accounting and finance search" />}
        label="Capability chapters"
        cta={<a className="pub-btn" href={mailto('Finance search enquiry, Talent Tree')}>Brief us</a>}
      >
        {chapters.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={activeChapter === id ? 'true' : undefined}>
            {label}
          </a>
        ))}
      </PubHeader>

      <main id="finance-main" tabIndex={-1}>
        {/* ── Cover ─────────────────────────────────────────────────────── */}
        <section className="tf-cover" aria-labelledby="finance-heading">
          <div className="pub-shell tf-cover-grid">
            <div className="tf-cover-copy">
              <p className="pub-label tf-cover-kind">Accounting and finance search, South Africa</p>
              <h1 id="finance-heading" className="pub-display">
                We don’t wait for the right finance professionals to apply. We go and find them.
              </h1>
              <p className="pub-lede">
                Talent Tree is a specialist search business rooted in the South African accounting and
                finance market. For specialist and business-critical appointments we search
                proactively: we research the market, map the talent pool and approach suitable
                professionals directly.
              </p>
              <div className="tf-cover-actions">
                <a className="pub-btn" href={mailto('Finance search brief, Talent Tree')}>
                  Brief a finance search <PubArrow />
                </a>
                <a className="pub-link pub-label" href="#track-record">See the track record</a>
              </div>
            </div>
            <dl className="tf-cover-facts">
              {coverFacts.map(([term, value, note]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd><strong>{value}</strong> <span>{note}</span></dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── The difference ────────────────────────────────────────────── */}
        <section className="tf-difference pub-section" id="approach" aria-labelledby="approach-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="approach-heading" className="pub-h2">Our approach is deliberately different from traditional recruitment</h2>
              <p className="pub-prose">
                We do not build searches around advertising a vacancy and waiting. Clients get access
                to a broader market, including experienced professionals who are performing well,
                progressing in their careers, and would never have applied.
              </p>
            </div>

            <table className="pub-register tf-compare">
              <caption className="visually-hidden">Advertising-led and search-led recruitment compared</caption>
              <thead>
                <tr>
                  <th scope="col"><span className="visually-hidden">Question</span></th>
                  <th scope="col">Advertising-led: whoever sees the vacancy and decides to apply</th>
                  <th scope="col">Search-led: the people the business actually needs</th>
                </tr>
              </thead>
              <tbody>
                {compareRows.map(([question, advert, search]) => (
                  <tr key={question}>
                    <th scope="row">{question}</th>
                    <td>{advert}</td>
                    <td className="tf-compare-search">{search}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <blockquote className="tf-manifesto">
              <p>
                The objective is simple. Don’t recruit only from the people who happen to be looking:
                identify the people the business actually needs, and go and find them.
              </p>
            </blockquote>
          </div>
        </section>

        {/* ── Numbers, set as one sentence ──────────────────────────────── */}
        <section className="tf-numbers pub-blue" aria-label="Talent Tree finance search in brief">
          <div className="pub-shell">
            <p className="tf-numbers-line">
              Specialist finance recruitment experience since <span className="pub-num">2010</span>:
              more than 15 years of change in the South African accounting profession, five
              professional accounting pathways, and the twelve named engagements on this page.
            </p>
          </div>
        </section>

        {/* ── Since 2010 ────────────────────────────────────────────────── */}
        <section className="tf-since pub-section" id="since-2010" aria-labelledby="since-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="since-heading" className="pub-h2">Specialist finance recruitment since 2010</h2>
              <p className="pub-prose">
                Our finance recruitment experience dates back to 2010: first in the niche-skills
                divisions of some of South Africa’s largest staffing groups, then through Talent Tree.
                That is more than 15 years of change in the profession and its employment market.
              </p>
            </div>

            <div className="tf-split tf-since-body">
              <div className="tf-timeline">
                <h3 className="pub-label">We have recruited through</h3>
                <ul>
                  {evolution.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
              <div className="tf-matters">
                <h3 className="pub-h2">That history matters.</h3>
                <div className="pub-prose">
                  <p>
                    A Financial Manager is not simply a Financial Manager. The right person may come
                    from a CA(SA), AGA(SA), SAIPA, CIMA or ACCA pathway, developed through audit,
                    commercial finance, management accounting, cost accounting, financial control or
                    operational finance.
                  </p>
                  <p>
                    Our job is to understand the difference, and to determine which background is
                    relevant to the client’s actual environment.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Pathways ──────────────────────────────────────────────────── */}
        <section className="tf-pathways-section pub-section pub-grey" id="pathways" aria-labelledby="pathways-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="pathways-heading" className="pub-h2">Understanding the South African accounting talent market</h2>
              <p className="pub-prose">
                Talent Tree searches across the major professional accounting pathways represented in
                the South African market.
              </p>
            </div>

            <div className="tf-pathways">
              <div className="tf-pathway-tabs" role="tablist" aria-label="Professional accounting pathways" onKeyDown={onPathwayKeyDown}>
                {pathways.map((item) => {
                  const selected = item.id === activePathway;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      id={`tf-pathway-tab-${item.id}`}
                      aria-selected={selected}
                      aria-controls={`tf-pathway-panel-${item.id}`}
                      tabIndex={selected ? 0 : -1}
                      className={`tf-pathway-tab${selected ? ' is-active' : ''}`}
                      onClick={() => setActivePathway(item.id)}
                    >
                      {item.logo ? (
                        <span className="tf-pathway-mark tf-logo-tile">
                          <img src={item.logo.src} alt="" loading="lazy" decoding="async" />
                        </span>
                      ) : (
                        <span className="tf-pathway-mark tf-logo-tile tf-logo-word" aria-hidden="true">
                          {item.wordmark}
                        </span>
                      )}
                      <span className="tf-pathway-short">{item.short}</span>
                      <span className="tf-pathway-name">{item.name}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className="tf-pathway-panel"
                role="tabpanel"
                id={`tf-pathway-panel-${pathway.id}`}
                aria-labelledby={`tf-pathway-tab-${pathway.id}`}
                key={pathway.id}
                tabIndex={-1}
              >
                <div className="tf-pathway-head">
                  {pathway.logo ? (
                    <span className="tf-pathway-panel-mark tf-logo-tile">
                      <img src={pathway.logo.src} alt={`${pathway.logo.alt} logo`} loading="lazy" decoding="async" />
                    </span>
                  ) : (
                    <span className="tf-pathway-panel-mark tf-logo-tile tf-logo-word" aria-hidden="true">
                      {pathway.wordmark}
                    </span>
                  )}
                  <div>
                    <p className="pub-label tf-pathway-panel-short">{pathway.short}</p>
                    <h3 className="pub-h2">{pathway.name}</h3>
                  </div>
                </div>
                <div className="tf-pathway-body">
                  <div className="pub-prose">
                    <p>{pathway.lead}</p>
                    {pathway.tail && <p>{pathway.tail}</p>}
                  </div>
                  <div>
                    <p className="pub-label tf-pathway-roles-label">{pathway.rolesLabel}</p>
                    <ul className="tf-pathway-roles">
                      {pathway.roles.map((role) => <li key={role}>{role}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Search method ─────────────────────────────────────────────── */}
        <section className="tf-method pub-section" id="method" aria-labelledby="method-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="method-heading" className="pub-h2">Six steps from brief to engaged market</h2>
              <p className="pub-prose">The same sequence runs on every mandate. Choose a step to read what happens inside it.</p>
            </div>

            <div className="tf-stepper">
              <div className="tf-steps" role="tablist" aria-label="Search approach steps" onKeyDown={onStepKeyDown}>
                {method.map((item, index) => {
                  const selected = index === activeStep;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      role="tab"
                      id={`tf-step-tab-${index}`}
                      aria-selected={selected}
                      aria-controls={`tf-step-panel-${index}`}
                      tabIndex={selected ? 0 : -1}
                      className={`tf-step${selected ? ' is-active' : ''}`}
                      onClick={() => setActiveStep(index)}
                    >
                      <span className="tf-step-number pub-num">{index + 1}</span>
                      <span className="tf-step-title">{item.title}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className="tf-step-panel"
                role="tabpanel"
                id={`tf-step-panel-${activeStep}`}
                aria-labelledby={`tf-step-tab-${activeStep}`}
                key={activeStep}
                tabIndex={-1}
              >
                <h3 className="pub-h2">{step.title}</h3>
                <p className="pub-lede">{step.lead}</p>
                <p className="pub-prose">{step.detail}</p>
                <p className="pub-small">Step {activeStep + 1} of {method.length}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Track record ──────────────────────────────────────────────── */}
        <section className="tf-track pub-section pub-grey" id="track-record" aria-labelledby="track-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="track-heading" className="pub-h2">Listed groups, multinationals and complex finance functions</h2>
              <p className="pub-prose">
                Our finance recruitment track record spans listed groups, multinational organisations,
                financial services, retail, manufacturing, technology, logistics and nonprofit
                organisations.
              </p>
            </div>

            <div className="tf-filters" role="group" aria-label="Filter by sector">
              {sectors.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`tf-filter${sector === item ? ' is-active' : ''}`}
                  aria-pressed={sector === item}
                  onClick={() => setSector(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <p className="tf-filter-count pub-small" role="status" aria-live="polite">
              Showing {visibleClients.length} of {clients.length} named engagements
            </p>

            <ul className="tf-clients">
              {visibleClients.map((client) => {
                const expanded = openClient === client.id;
                return (
                  <li className="tf-client" key={client.id}>
                    <div className="tf-client-mark">
                      {client.logo ? (
                        <>
                          <img src={client.logo.src} alt={`${client.logo.alt} logo`} loading="lazy" decoding="async" />
                          {client.logoSecondary && (
                            <img
                              className="tf-client-mark-second"
                              src={client.logoSecondary.src}
                              alt={`${client.logoSecondary.alt} logo`}
                              loading="lazy"
                              decoding="async"
                            />
                          )}
                        </>
                      ) : (
                        <span className="tf-client-mark-word">
                          {client.wordmark ? (
                            <>
                              <span className="tf-client-mark-word-main">{client.wordmark[0]}</span>
                              <span className="tf-client-mark-word-sub">{client.wordmark[1]}</span>
                            </>
                          ) : (
                            client.name
                          )}
                        </span>
                      )}
                    </div>
                    <div className="tf-client-body">
                      <h3 className="pub-h3">{client.name}</h3>
                      <p className="pub-small">{client.sector}</p>
                      <p className="tf-client-lead">{client.lead}</p>
                    </div>
                    <div className="tf-client-more">
                      <button
                        type="button"
                        className="tf-client-toggle"
                        aria-expanded={expanded}
                        aria-controls={`tf-client-panel-${client.id}`}
                        onClick={() => setOpenClient(expanded ? null : client.id)}
                      >
                        <span>{expanded ? 'Hide appointments' : 'Appointments included'}</span>
                        <span className="tf-mark" aria-hidden="true" />
                      </button>
                      <div className="tf-client-panel" id={`tf-client-panel-${client.id}`} hidden={!expanded}>
                        <ul>
                          {client.roles.map((role) => <li key={role}>{role}</li>)}
                        </ul>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ── What we recruit ───────────────────────────────────────────── */}
        <section className="tf-disciplines-section pub-section" id="disciplines" aria-labelledby="disciplines-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="disciplines-heading" className="pub-h2">Across the finance career spectrum</h2>
              <p className="pub-prose">
                Our capability extends across the finance career spectrum, and is strongest in
                specialist, professionally trained and leadership talent.
              </p>
            </div>
            <dl className="tf-disciplines">
              {disciplines.map((group) => (
                <div className="tf-discipline" key={group.id}>
                  <dt className="pub-h3">{group.title}</dt>
                  <dd>
                    <ul>
                      {group.roles.map((role) => <li key={role}>{role}</li>)}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── Why it matters ────────────────────────────────────────────── */}
        <section className="tf-hidden pub-section pub-blue" id="hidden-market" aria-labelledby="hidden-heading">
          <div className="pub-shell">
            <div className="tf-split">
              <h2 id="hidden-heading" className="pub-h2">Who should we be speaking to, whether they are looking or not?</h2>
              <p className="pub-prose">
                Recruiting available candidates and searching the market for the right candidate are
                fundamentally different. Advertising surfaces people who see the vacancy and apply. A
                proactive search asks a different question, and that changes the size and quality of
                the talent pool.
              </p>
            </div>
            <ul className="tf-market-list">
              {hiddenMarket.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="tf-market-punch">
              Those are precisely the people a search methodology is designed to uncover.
            </p>
          </div>
        </section>

        {/* ── More than a CV database ───────────────────────────────────── */}
        <section className="tf-research-section pub-section" aria-labelledby="research-heading">
          <div className="pub-shell tf-split">
            <div>
              <h2 id="research-heading" className="pub-h2">More than a CV database</h2>
              <p className="pub-prose tf-research-intro">
                Market knowledge, research, search methodology, technology and direct human
                engagement. Before we approach anybody, we investigate:
              </p>
            </div>
            <div>
              <ul className="tf-research">
                {research.map((question) => <li key={question}>{question}</li>)}
              </ul>
              <p className="tf-research-who">And importantly: who isn’t?</p>
              <p className="pub-lede">We then go after the market.</p>
            </div>
          </div>
        </section>

        {/* ── Contact ───────────────────────────────────────────────────── */}
        <section className="tf-contact pub-section pub-ink" id="contact" aria-labelledby="contact-heading">
          <div className="pub-shell tf-contact-grid">
            <div>
              <h2 id="contact-heading" className="pub-display">
                When the right finance professional isn’t applying for the job, we go and find them.
              </h2>
              <p className="pub-lede tf-contact-lead">
                Specialist finance recruitment experience since 2010, built on proactive search,
                market mapping, passive talent and professional accounting expertise.
              </p>
            </div>
            <div className="tf-contact-card">
              <h3 className="pub-h3">Brief a finance search</h3>
              <p className="pub-prose">
                Tell us the appointment, the reporting environment and the deadline. We will tell you
                where that capability sits and how we would reach it.
              </p>
              <a className="email-link tf-email" href={mailto('Finance search brief, Talent Tree')}>{EMAIL}</a>
              <div className="tf-contact-actions">
                <a className="pub-btn" href={mailto('Finance search brief, Talent Tree')}>
                  Email us about a finance brief <PubArrow />
                </a>
                <button className="pub-btn pub-btn-line" type="button" onClick={() => copyEmail(EMAIL)}>
                  {copied === EMAIL ? 'Address copied' : 'Copy address'}
                </button>
                <button className="pub-btn pub-btn-line" type="button" onClick={() => window.print()}>
                  Print or save as PDF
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
          </div>
        </section>
      </main>

      <PubFooter
        about="Talent Tree accounting and finance search, South Africa. Specialist finance recruitment experience since 2010."
        pageLabel="Capability chapters"
        pageLinks={chapters.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
      />
    </div>
  );
}
