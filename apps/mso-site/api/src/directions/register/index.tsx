import {
  company,
  faqs,
  findService,
  processSteps,
  type Service,
  type ServiceSlug,
  services,
  testimonials,
  work,
  type WorkSlot,
} from "@mso-site/core/content";
import { ArrowRight, Check, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { navItems, paths } from "~/prototype/directions";
import { EnquiryForm } from "~/prototype/enquiry/enquiry-form";
import { MobileMenu } from "~/prototype/mobile-menu";
import { DraftNote, Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { StickyCta } from "~/prototype/sticky-cta";
import { FlowLines } from "./flow-lines";
import styles from "./register.module.css";
import { ServicePicker } from "./service-picker";

const to = paths("register");

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.root}>
      <header className={styles.header} data-section="Header">
        <Link href={to.home} className={styles.wordmark}>
          {company.name}
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          {navItems.map((item) => (
            <Link key={item.id} href={to.section(item.id)}>
              {item.label}
            </Link>
          ))}
        </nav>
        <Link href={to.contact()} className={styles.headerCta}>
          Start a project
        </Link>
        <MobileMenu direction="register" className={styles.menu} />
      </header>
      <main id="main">{children}</main>
      <footer className={styles.footer} data-section="Footer">
        <p className={styles.wordmark}>{company.name}</p>
        <ul>
          {services.map((service) => (
            <li key={service.slug}>
              <Link href={to.service(service.slug)}>{service.name}</Link>
            </li>
          ))}
        </ul>
        <ul>
          <li>
            <Placeholder value={company.email} />
          </li>
          <li>
            <Placeholder value={company.phone} />
          </li>
          <li>
            <Placeholder value={company.location} />
          </li>
          <li>
            <Placeholder value={company.privacyPolicy} />
          </li>
        </ul>
      </footer>
      <StickyCta href={to.contact()} className={styles.sticky} />
    </div>
  );
}

function WorkRecord({ slot }: { slot: WorkSlot }) {
  return (
    <article className={styles.record}>
      <div className={styles.recordArt} data-kind={slot.service}>
        <FlowLines kind={slot.service} className={styles.lines} />
      </div>
      <h3>
        <Placeholder value={slot.project} />
      </h3>
      <dl>
        <div>
          <dt>Client</dt>
          <dd>
            <Placeholder value={slot.client} />
          </dd>
        </div>
        <div>
          <dt>Service</dt>
          <dd>{findService(slot.service)?.name}</dd>
        </div>
        <div>
          <dt>Outcome</dt>
          <dd>
            <Placeholder value={slot.outcome} />
          </dd>
        </div>
      </dl>
    </article>
  );
}

function Questions() {
  return (
    <section id="faq" className={styles.split} data-section="FAQ">
      <h2>Common questions</h2>
      <div className={styles.questions}>
        {faqs.map((faq) => (
          <details key={faq.id}>
            <summary>
              {faq.question} <Plus aria-hidden size={20} />
            </summary>
            <p>
              <PlaceholderBlock value={faq.answer} />
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <h2>Tell us what you need. We'll start with the problem.</h2>
      <div>
        <Link href={to.contact(service)} className={styles.buttonLight}>
          Start a project <ArrowRight aria-hidden size={18} />
        </Link>
        <p>
          Or write to <Placeholder value={company.email} />
        </p>
      </div>
    </section>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <div>
          <h1>Software built around the way your business runs.</h1>
          <p className={styles.lead}>
            Mobile apps, web apps, AI automation and bespoke systems, designed and built to take
            work off your team.
          </p>
          <Link href={to.section("work")} className={styles.textLink}>
            See selected work
          </Link>
        </div>
        <ServicePicker />
      </section>
      <div className={styles.band} data-section="Hero illustration">
        <FlowLines kind="ai-automation" className={styles.lines} animate />
        <p>
          <span>How work moves today</span>
          <span>How it moves in one system</span>
        </p>
      </div>

      <section id="services" className={styles.section} data-section="Services">
        <h2>Services</h2>
        <table className={styles.services}>
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">What it covers</th>
              <th scope="col">A good fit when</th>
            </tr>
          </thead>
          <tbody>
            {services.map((service) => (
              <tr key={service.slug}>
                <th scope="row">
                  <Link href={to.service(service.slug)}>
                    {service.name} <ArrowRight aria-hidden size={20} />
                  </Link>
                </th>
                <td>{service.summary}</td>
                <td>{service.fits[0]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <DraftNote>Draft service descriptions</DraftNote>
      </section>

      <section id="work" className={styles.section} data-section="Selected work">
        <h2>Selected work</h2>
        <div className={styles.records}>
          {work.map((slot) => (
            <WorkRecord key={slot.id} slot={slot} />
          ))}
        </div>
      </section>

      <section id="process" className={styles.process} data-section="Process">
        <div className={styles.inner}>
          <h2>How a project runs</h2>
          <ol>
            {processSteps.map((step) => (
              <li key={step.name}>
                <h3>{step.name}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
          <DraftNote>Draft process</DraftNote>
        </div>
      </section>

      <section className={styles.split} data-section="Testimonials">
        <h2>What clients say</h2>
        <div className={styles.quotes}>
          {testimonials.map((item) => (
            <figure key={item.id}>
              <blockquote>
                <PlaceholderBlock value={item.quote} />
              </blockquote>
              <figcaption>
                <Placeholder value={item.person} />
                <Placeholder value={item.role} />
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <Questions />
      <Closing />
    </>
  );
}

function ServicePage({ service }: { service: Service }) {
  const related = work.find((slot) => slot.service === service.slug) ?? work[0];
  return (
    <>
      <section className={styles.serviceHero} data-cta-zone data-section="Service hero">
        <div>
          <p className={styles.crumb}>
            <Link href={to.section("services")}>Services</Link> / {service.name}
          </p>
          <h1>{service.headline}</h1>
          <p className={styles.lead}>{service.intro}</p>
          <Link href={to.contact(service.slug)} className={styles.button}>
            Start a project <ArrowRight aria-hidden size={18} />
          </Link>
        </div>
        <div className={styles.serviceArt}>
          <FlowLines kind={service.slug} className={styles.lines} animate />
        </div>
      </section>

      <section className={styles.split} data-section="Good fit">
        <h2>A good fit when</h2>
        <ul className={styles.fits}>
          {service.fits.map((fit) => (
            <li key={fit}>
              <Check aria-hidden size={22} /> {fit}
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.split} data-section="What's included">
        <h2>What's included</h2>
        <div>
          <dl className={styles.includes}>
            {service.includes.map((item) => (
              <div key={item.title}>
                <dt>{item.title}</dt>
                <dd>{item.detail}</dd>
              </div>
            ))}
          </dl>
          <DraftNote>Draft scope</DraftNote>
        </div>
      </section>

      {related !== undefined && (
        <section className={styles.split} data-section="Related work">
          <h2>Related work</h2>
          <WorkRecord slot={related} />
        </section>
      )}

      <section className={styles.split} data-section="Other services">
        <h2>Other services</h2>
        <ul className={styles.others}>
          {services
            .filter((other) => other.slug !== service.slug)
            .map((other) => (
              <li key={other.slug}>
                <Link href={to.service(other.slug)}>
                  {other.name} <ArrowRight aria-hidden size={18} />
                </Link>
              </li>
            ))}
        </ul>
      </section>
      <Closing service={service.slug} />
    </>
  );
}

function Contact({ service }: { service: ServiceSlug | undefined }) {
  return (
    <section className={styles.contact} data-section="Contact">
      <div>
        <h1>Start a project</h1>
        <p className={styles.lead}>
          A few lines are enough. Name, email and a short description are all we need to reply.
        </p>
        <h2>Prefer to talk?</h2>
        <ul>
          <li>
            <Placeholder value={company.email} />
          </li>
          <li>
            <Placeholder value={company.phone} />
          </li>
        </ul>
      </div>
      <EnquiryForm key={service} direction="register" service={service} />
    </section>
  );
}

export const register = { Shell, Home, ServicePage, Contact };
