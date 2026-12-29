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
import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { navItems, paths } from "~/prototype/directions";
import { EnquiryForm } from "~/prototype/enquiry/enquiry-form";
import { MobileMenu } from "~/prototype/mobile-menu";
import { DraftNote, Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { StickyCta } from "~/prototype/sticky-cta";
import styles from "./playset.module.css";
import { ToyPit } from "./toy-pit";
import { Machine, Quilt } from "./toys";

const to = paths("playset");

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
        <MobileMenu direction="playset" className={styles.menu} />
      </header>
      <main id="main" className={styles.wall}>
        {children}
      </main>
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

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <div>
        <h2>Got a piece that doesn’t fit?</h2>
        <p>Tell us which one. We’ll work out what goes there.</p>
        <Link href={to.contact(service)} className={styles.button}>
          Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
        </Link>
      </div>
      <ToyPit count={6} />
    </section>
  );
}

function ServiceTile({ service }: { service: Service }) {
  return (
    <Link href={to.service(service.slug)} className={styles.tile} data-service={service.slug}>
      <span>
        <strong>{service.name}</strong>
        <span>{service.summary}</span>
      </span>
      <Machine service={service.slug} />
    </Link>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <div className={styles.pitch}>
          <h1>Let’s build the thing your work is missing.</h1>
          <div>
            <p className={styles.lead}>
              Mobile apps, web apps, AI automation and bespoke systems, made to fit the way you
              already do things.
            </p>
            <Link href={to.contact()} className={styles.button}>
              Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
            </Link>
          </div>
        </div>
        <ToyPit className={styles.heroPit} />
      </section>

      <section id="services" className={styles.services} data-section="Services">
        <div className={styles.note}>
          <h2>What shall we make?</h2>
          <DraftNote>Draft service descriptions</DraftNote>
        </div>
        {(["ai-automation", "mobile-apps", "web-apps", "bespoke-systems"] as const).map((slug) => {
          const service = findService(slug);
          return service && <ServiceTile key={slug} service={service} />;
        })}
      </section>

      <section id="work" className={styles.work} data-section="Selected work">
        <h2 className="sr-only">Selected work</h2>
        {work.map((slot, index) => (
          <article key={slot.id}>
            <Quilt service={slot.service} across={index === 0 ? 6 : 4} down={index === 0 ? 6 : 4} />
            <div>
              <h3>
                <Placeholder value={slot.project} />
              </h3>
              <p>
                <Placeholder value={slot.client} />
              </p>
              <p className={styles.tag}>{findService(slot.service)?.name}</p>
              <p>
                <PlaceholderBlock value={slot.outcome} />
              </p>
            </div>
          </article>
        ))}
      </section>

      <section id="process" className={styles.process} data-section="Process">
        <h2>How we play it</h2>
        <div>
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden>
            <path d="M0 18C100 18 100 82 300 82S400 18 500 18s100 64 200 64 200-64 300-64" />
          </svg>
          <ol>
            {processSteps.map((step) => (
              <li key={step.name}>
                <h3>{step.name}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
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
        <h2>Good questions</h2>
        <div>
          {faqs.map((faq) => (
            <details key={faq.id}>
              <summary>
                {faq.question} <ChevronDown aria-hidden size={24} strokeWidth={3} />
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
      <section
        className={styles.serviceHero}
        data-service={service.slug}
        data-cta-zone
        data-section="Service hero"
      >
        <div>
          <p>
            <Link href={to.section("services")}>Services</Link> / {service.name}
          </p>
          <h1>{service.headline}</h1>
          <Link href={to.contact(service.slug)} className={styles.button}>
            Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
          </Link>
        </div>
        <Machine service={service.slug} />
      </section>

      <section className={styles.intro} data-section="Introduction">
        <p>{service.intro}</p>
        <div>
          <h2>Sound familiar?</h2>
          <ul>
            {service.fits.map((fit) => (
              <li key={fit}>{fit}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.includes} data-section="What's included">
        <h2>In the box</h2>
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
          <Quilt service={related.service} across={8} down={4} />
          <div>
            <h2>
              <Placeholder value={related.project} />
            </h2>
            <p>
              <Placeholder value={related.client} />
            </p>
            <p>
              <PlaceholderBlock value={related.outcome} />
            </p>
          </div>
        </section>
      )}

      <section className={styles.others} data-section="Other services">
        <h2 className="sr-only">Other services</h2>
        {services
          .filter((other) => other.slug !== service.slug)
          .map((other) => (
            <ServiceTile key={other.slug} service={other} />
          ))}
      </section>
      <Closing service={service.slug} />
    </>
  );
}

function Contact({ service }: { service: ServiceSlug | undefined }) {
  return (
    <section className={styles.contact} data-section="Contact">
      <div>
        <div className={styles.pitch}>
          <h1>What are we building?</h1>
          <p className={styles.lead}>Half an idea is a fine place to start.</p>
        </div>
        <ToyPit className={styles.heroPit} />
      </div>
      <EnquiryForm key={service} direction="playset" service={service} />
    </section>
  );
}

export const playset = { Shell, Home, ServicePage, Contact };
