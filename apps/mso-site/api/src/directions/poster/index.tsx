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
} from "@mso-site/core/content";
import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { navItems, paths } from "~/prototype/directions";
import { EnquiryForm } from "~/prototype/enquiry/enquiry-form";
import { MobileMenu } from "~/prototype/mobile-menu";
import { DraftNote, Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { StickyCta } from "~/prototype/sticky-cta";
import { FitLines, spoken } from "./fit-lines";
import { headlines } from "./headlines";
import styles from "./poster.module.css";
import { TypeArt } from "./type-art";

const to = paths("poster");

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
        <MobileMenu direction="poster" className={styles.menu} />
      </header>
      <main id="main">{children}</main>
      <footer className={styles.footer} data-section="Footer">
        <p className={styles.footerName}>{company.name}</p>
        <ul>
          {services.map((service) => (
            <li key={service.slug}>
              <Link href={to.service(service.slug)}>{service.name}</Link>
            </li>
          ))}
        </ul>
        <ul>
          {[company.email, company.phone, company.location, company.privacyPolicy].map((value) => (
            <li key={value.label}>
              <Placeholder value={value} />
            </li>
          ))}
        </ul>
      </footer>
      <StickyCta href={to.contact()} className={styles.sticky} />
    </div>
  );
}

/** The button is a full-width band, because nothing on this page is small. */
function CtaBand({ service }: { service?: ServiceSlug }) {
  return (
    <Link href={to.contact(service)} className={styles.band}>
      Start a project <ArrowRight aria-hidden strokeWidth={3} />
    </Link>
  );
}

function ServiceRows({ except }: { except?: ServiceSlug }) {
  return (
    <ul className={styles.rows}>
      {services
        .filter((service) => service.slug !== except)
        .map((service) => (
          <li key={service.slug} data-service={service.slug}>
            <Link href={to.service(service.slug)}>
              <span className={styles.rowName}>{service.name}</span>
              <span className={styles.rowText}>{service.summary}</span>
            </Link>
          </li>
        ))}
    </ul>
  );
}

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <h2 aria-label={spoken(headlines.closing)}>
        <FitLines text={headlines.closing} />
      </h2>
      <CtaBand {...(service === undefined ? {} : { service })} />
    </section>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <h1 aria-label={spoken(headlines.home)} className={styles.opening}>
          <FitLines text={headlines.home} />
        </h1>
        <p className={styles.lead}>
          We design and build mobile apps, web apps, AI automation and bespoke systems that take the
          slow, repeated work off your team.
        </p>
        <CtaBand />
      </section>

      <section id="services" className={styles.services} data-section="Services">
        <h2 className="sr-only">Services</h2>
        <ServiceRows />
        <DraftNote>Draft service descriptions</DraftNote>
      </section>

      <section id="work" className={styles.work} data-section="Selected work">
        <h2>Selected work</h2>
        <div>
          {work.map((slot) => (
            <article key={slot.id}>
              <TypeArt service={slot.service} />
              <h3>
                <Placeholder value={slot.project} />
              </h3>
              <p>
                <Placeholder value={slot.client} />, {findService(slot.service)?.name}
              </p>
              <p>
                <PlaceholderBlock value={slot.outcome} />
              </p>
            </article>
          ))}
        </div>
      </section>

      <section id="process" className={styles.process} data-section="Process">
        <h2>Five steps, start to finish</h2>
        <ol>
          {processSteps.map((step, index) => (
            <li key={step.name}>
              <span aria-hidden>{index + 1}</span>
              <h3>{step.name}</h3>
              <p>{step.detail}</p>
            </li>
          ))}
        </ol>
        <DraftNote>Draft process</DraftNote>
      </section>

      <section className={styles.quotes} data-section="Testimonials">
        <h2 className="sr-only">What clients say</h2>
        {testimonials.map((item) => (
          <figure key={item.id}>
            <blockquote>
              <PlaceholderBlock value={item.quote} />
            </blockquote>
            <figcaption>
              <Placeholder value={item.person} />, <Placeholder value={item.role} />
            </figcaption>
          </figure>
        ))}
      </section>

      <section id="faq" className={styles.faq} data-section="FAQ">
        <h2>Asked first</h2>
        <div>
          {faqs.map((faq) => (
            <details key={faq.id}>
              <summary>
                {faq.question} <Plus aria-hidden strokeWidth={3} />
              </summary>
              <p>
                <PlaceholderBlock value={faq.answer} />
              </p>
            </details>
          ))}
        </div>
      </section>
      <Closing />
    </>
  );
}

function ServicePage({ service }: { service: Service }) {
  const related = work.find((slot) => slot.service === service.slug) ?? work[0];
  return (
    <>
      <section className={styles.serviceHero} data-cta-zone data-section="Service hero">
        <p className={styles.crumb}>
          <Link href={to.section("services")}>Services</Link> / {service.name}
        </p>
        <h1 aria-label={service.headline} className={styles.opening}>
          <FitLines text={headlines[service.slug]} />
        </h1>
        <CtaBand service={service.slug} />
      </section>

      <section className={styles.pitch} data-section="Introduction">
        <p>{service.intro}</p>
        <TypeArt service={service.slug} />
      </section>

      <section className={styles.fits} data-section="Good fit">
        <h2>Call us when</h2>
        <ul>
          {service.fits.map((fit) => (
            <li key={fit}>{fit}</li>
          ))}
        </ul>
      </section>

      <section className={styles.includes} data-section="What's included">
        <h2>What you get</h2>
        <dl>
          {service.includes.map((item) => (
            <div key={item.title}>
              <dt>{item.title}</dt>
              <dd>{item.detail}</dd>
            </div>
          ))}
        </dl>
        <DraftNote>Draft scope</DraftNote>
      </section>

      {related !== undefined && (
        <section className={styles.related} data-section="Related work">
          <h2>
            <Placeholder value={related.project} />
          </h2>
          <p>
            For <Placeholder value={related.client} />
          </p>
          <p>
            <PlaceholderBlock value={related.outcome} />
          </p>
        </section>
      )}

      <section className={styles.services} data-section="Other services">
        <h2 className="sr-only">Other services</h2>
        <ServiceRows except={service.slug} />
      </section>
      <Closing service={service.slug} />
    </>
  );
}

function Contact({ service }: { service: ServiceSlug | undefined }) {
  return (
    <section className={styles.contact} data-section="Contact">
      <div>
        <h1 aria-label={spoken(headlines.contact)}>
          <FitLines text={headlines.contact} />
        </h1>
        <p className={styles.lead}>A few plain lines will do. Name, email, and what’s slow.</p>
      </div>
      <EnquiryForm key={service} direction="poster" service={service} />
    </section>
  );
}

export const poster = { Shell, Home, ServicePage, Contact };
