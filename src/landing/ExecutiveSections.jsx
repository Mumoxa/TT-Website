import { useEffect, useState, useRef } from 'react';
import { PubArrow, PubFooter, PubHeader } from '../public/PublicChrome.jsx';

const navigation = [
  ['Capabilities', 'services'],
  ['Track record', 'clients'],
  ['Why us', 'why'],
];

export function LandingHeader({ logo }) {
  const [activeSection, setActiveSection] = useState('');

  useEffect(() => {
    const update = () => {
      let current = '';
      for (const id of ['clients', 'services', 'why']) {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= 180) current = id;
      }
      setActiveSection(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <PubHeader logo={logo} cta={<a className="pub-btn" href="#contact">Brief a mandate</a>}>
      {navigation.map(([label, id]) => (
        <a key={id} href={`#${id}`} aria-current={activeSection === id ? 'location' : undefined}>{label}</a>
      ))}
      <a href="/profile">Company profile</a>
    </PubHeader>
  );
}

export function ExecutiveHero({ visual = null }) {
  return (
    <section className="ex-hero" aria-labelledby="hero-heading">
      <div className="pub-shell">
        <h1 id="hero-heading" className="pub-display">We Don't Post Job Ads.<br /> We Headhunt the Unreachable.</h1>
        <div className="ex-hero-body">
          <div className="ex-hero-copy">
            <p className="pub-lede">Executive search and niche technical hiring across actuarial, data, systems and cloud AI.</p>
            <p className="pub-prose">We headhunt the in-demand professionals who never answer job ads, and we present your opportunity so that the right person takes the call.</p>
            <div className="ex-hero-actions">
              <a className="pub-btn" href="#contact">Brief a mandate <PubArrow /></a>
              <a className="pub-link pub-label" href="#approach">How a mandate runs</a>
            </div>
            <p className="ex-hero-more pub-small">
              Talent Tree Consulting, South Africa. <a className="pub-link" href="#clients">See who we work with</a>.
            </p>
          </div>
          {visual}
        </div>
      </div>
    </section>
  );
}

/* The three facts read as one sentence, not a counter strip. */
export function ValueMetrics({ stats }) {
  const established = stats[0].value;
  return (
    <section className="ex-facts pub-blue" aria-label="Talent Tree in brief">
      <div className="pub-shell">
        <p className="ex-facts-line">
          Established in South Africa in <span className="pub-num">{established}</span>. All of our sourcing is
          direct headhunting, and we place no public job advertisements.
        </p>
      </div>
    </section>
  );
}

const partnerSectors = [
  { title: 'JSE and global financial institutions', description: 'Specialist talent at the centre of the business: actuarial, pricing and risk mandates built on long market relationships.', focus: 'Actuarial, pricing, risk', anchor: 'client-mandate-04' },
  { title: 'Dual-listed fintech and IoT', description: 'The specialists behind secure telemetry systems, cloud management suites and global transaction platforms.', focus: 'Telemetry, cloud infrastructure', anchor: 'client-mandate-06' },
  { title: 'Predictive AI and analytics', description: 'Professionals for the teams behind advanced predictive models, data platforms and cloud AI.', focus: 'Data science, cloud AI', anchor: 'client-mandate-07' },
  { title: 'Niche executive mandates', description: 'Discreet, relationship-led search for leadership and business-critical appointments.', focus: 'C-suite, board appointments', anchor: 'client-mandate-09' },
];

export function PartnerBento({ onExplore }) {
  return (
    <section className="ex-partners pub-section" id="clients" aria-labelledby="partners-heading">
      <div className="pub-shell ex-partners-grid">
        <div className="ex-partners-head">
          <h2 id="partners-heading" className="pub-h2">Who we partner with</h2>
          <p className="pub-prose">Companies give these mandates to one partner. Winning them took years of delivery, and keeping them takes the same standard every week.</p>
        </div>
        <ul className="ex-sectors">
          {partnerSectors.map((sector) => (
            <li key={sector.title}>
              <h3 className="pub-h3">
                <a href={`#${sector.anchor}`} onClick={(event) => { event.preventDefault(); onExplore(sector.anchor); }}>
                  {sector.title}<PubArrow />
                </a>
              </h3>
              <p className="pub-prose">{sector.description}</p>
              <p className="pub-small">{sector.focus}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const focusAreas = ['Direct headhunting for scarce skills', 'Discreet, relationship-led leadership search', 'Talent intelligence and salary benchmarking', 'Coordinated multi-role deployment'];

export function CapabilitiesSwitcher({ services }) {
  const [activeService, setActiveService] = useState(0);
  const tabs = useRef([]);
  const onKeyDown = (event, index) => {
    let next;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % services.length;
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index + services.length - 1) % services.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = services.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    setActiveService(next);
    tabs.current[next]?.focus();
  };
  return (
    <section className="ex-capabilities pub-section pub-grey" id="services" aria-labelledby="services-heading">
      <div className="pub-shell ex-capability-grid">
        <div>
          <h2 id="services-heading" className="pub-h2">Four kinds of search</h2>
          <p className="pub-small ex-capability-hint">Choose one to see how the mandate runs.</p>
          <div className="ex-capability-tabs" role="tablist" aria-label="Search capabilities" aria-orientation="vertical">
            {services.map((service, index) => (
              <button ref={(node) => { tabs.current[index] = node; }} className="service-toggle ex-capability-tab" key={service.title} type="button" role="tab" id={`capability-tab-${index}`} aria-selected={activeService === index} aria-controls={`service-panel-${index}`} tabIndex={activeService === index ? 0 : -1} onClick={() => setActiveService(index)} onKeyDown={(event) => onKeyDown(event, index)}>
                {service.title}
              </button>
            ))}
          </div>
        </div>
        <div className="ex-capability-panels">
          {services.map((service, index) => (
            <div className="ex-capability-panel" key={service.title} id={`service-panel-${index}`} role="tabpanel" aria-labelledby={`capability-tab-${index}`} tabIndex={0} hidden={activeService !== index}>
              <h3 className="pub-h2">{service.title}</h3>
              <p className="pub-label ex-capability-focus">{focusAreas[index]}</p>
              <div className="pub-prose">
                <p>{service.summary}</p>
                <p>{service.detail}</p>
              </div>
              <a className="pub-btn pub-btn-line" href="#contact">Discuss {service.title.toLowerCase()} <PubArrow /></a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CorePillars({ differentiators }) {
  const pillars = [
    ['Our own databases', differentiators[0][2]],
    ['We tell the story of the role', differentiators[2][2]],
    ['Proactive by habit', differentiators[4][2]],
    ['An extension of your HR team', differentiators[3][2]],
    ['Cost-effective on critical hires', differentiators[5][2]],
    ['Discretion and market depth', `${differentiators[1][2]} Every conversation is confidential, and nothing moves without your say-so.`],
  ];
  return (
    <section className="ex-why pub-section" id="why" aria-labelledby="why-heading">
      <div className="pub-shell ex-why-grid">
        <div className="ex-why-head">
          <h2 id="why-heading" className="pub-h2">Why clients stop advertising</h2>
          <p className="pub-prose">We built the firm on relationships and discretion, and on the view that the best people are rarely looking.</p>
        </div>
        <dl className="ex-why-list">
          {pillars.map(([title, text]) => (
            <div key={title}>
              <dt className="pub-h3">{title}</dt>
              <dd className="pub-prose">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function DirectContact() {
  return (
    <section className="ex-contact pub-section pub-blue" id="contact" aria-labelledby="contact-heading">
      <div className="pub-shell ex-contact-grid">
        <h2 id="contact-heading" className="pub-display">Start a confidential discussion.</h2>
        <div className="ex-contact-copy">
          <h3 className="pub-h3">Tell us the role nobody can fill.</h3>
          <p className="pub-prose">Give us enough to make the first conversation useful: the skill, the market and the deadline. We will tell you honestly whether we can reach the people you need.</p>
          <a className="ex-email" href="mailto:hello@talenttree.co.za">hello@talenttree.co.za</a>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <PubFooter
      about="Talent Tree Consulting is a niche-skills recruitment and executive search firm, established in South Africa in 2013."
      pageLinks={<>
        <a href="#services">Capabilities</a>
        <a href="#clients">Track record</a>
        <a href="#approach">How a mandate runs</a>
        <a href="#contact">Contact</a>
      </>}
    />
  );
}
