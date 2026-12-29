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
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { navItems, paths } from "~/prototype/directions";
import { EnquiryForm } from "~/prototype/enquiry/enquiry-form";
import { MobileMenu } from "~/prototype/mobile-menu";
import { DraftNote, Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { StickyCta } from "~/prototype/sticky-cta";
import { Composer } from "./composer";
import styles from "./horizon.module.css";

const to = paths("horizon");

type Hour = "morning" | "midday" | "dusk" | "night";

const views: Record<Hour, string> = {
  morning: "Painting of a farm track through golden grassland on a pale, clear morning",
  midday: "The same valley at midday, green under a bright blue sky",
  dusk: "The same valley at dusk, with a rose sky and lights coming on in the farm buildings",
  night: "The same valley at night, with a few lit windows under the stars",
};

const hours: Record<ServiceSlug, Hour> = {
  "mobile-apps": "morning",
  "web-apps": "midday",
  "ai-automation": "dusk",
  "bespoke-systems": "night",
};

function Valley({ hour, priority = false }: { hour: Hour; priority?: boolean }) {
  return (
    <Image
      src={`/horizon/${hour}.webp`}
      alt={views[hour]}
      width={1280}
      height={720}
      sizes="(max-width: 767px) 200vw, 100vw"
      priority={priority}
      className={styles.valley}
    />
  );
}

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
        <MobileMenu direction="horizon" className={styles.menu} />
      </header>
      <main id="main">{children}</main>
      <footer className={styles.footer} data-section="Footer">
        <p className={styles.footerName}>{company.name}</p>
        <p>
          {services.map((service) => (
            <Link key={service.slug} href={to.service(service.slug)}>
              {service.name}
            </Link>
          ))}
        </p>
        <p>
          <Placeholder value={company.email} />
          <Placeholder value={company.phone} />
          <Placeholder value={company.location} />
          <Placeholder value={company.privacyPolicy} />
        </p>
      </footer>
      <StickyCta href={to.contact()} className={styles.sticky} />
    </div>
  );
}

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <Valley hour="night" />
      <div>
        <h2>Let’s get you home on time.</h2>
        <Link href={to.contact(service)} className={styles.buttonLight}>
          Start a project <ArrowRight aria-hidden size={20} />
        </Link>
      </div>
    </section>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <Valley hour="morning" priority />
        <div>
          <h1>Get your day back.</h1>
          <p className={styles.lead}>
            We design and build mobile apps, web apps, AI automation and bespoke systems that take
            on the slow work.
          </p>
          <Composer />
        </div>
      </section>

      <div className={styles.daylight}>
        <section id="services" className={styles.services} data-section="Services">
          <h2>What would help?</h2>
          <ul>
            {services.map((service) => (
              <li key={service.slug}>
                <h3>
                  <Link href={to.service(service.slug)}>{service.name}</Link>
                </h3>
                <p>{service.summary}</p>
              </li>
            ))}
          </ul>
          <DraftNote>Draft service descriptions</DraftNote>
        </section>

        <section id="work" className={styles.work} data-section="Selected work">
          <h2>Out in the world</h2>
          <div>
            {work.map((slot) => (
              <article key={slot.id}>
                <div className={styles.pane} />
                <h3>
                  <Placeholder value={slot.project} />
                </h3>
                <p>
                  <Placeholder value={slot.client} />
                  <br />
                  {findService(slot.service)?.name}
                </p>
                <p>
                  <PlaceholderBlock value={slot.outcome} />
                </p>
              </article>
            ))}
          </div>
        </section>

        <section id="process" className={styles.process} data-section="Process">
          <h2>The way there</h2>
          <div>
            <svg viewBox="0 0 400 1000" preserveAspectRatio="none" aria-hidden>
              <path d="M200 0C200 60 60 60 60 140S340 240 340 320 60 420 60 500s280 100 280 180S60 780 60 860s140 80 140 140" />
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
      </div>

      <section className={styles.quotes} data-section="Testimonials">
        <Valley hour="dusk" />
        <h2 className="sr-only">What clients say</h2>
        <div>
          {testimonials.map((item) => (
            <figure key={item.id}>
              <blockquote>
                <PlaceholderBlock value={item.quote} />
              </blockquote>
              <figcaption>
                <Placeholder value={item.person} />
                <br />
                <Placeholder value={item.role} />
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="faq" className={styles.faq} data-section="FAQ">
        <h2>Things people wonder</h2>
        <div>
          {faqs.map((faq) => (
            <details key={faq.id}>
              <summary>
                {faq.question} <ChevronDown aria-hidden size={22} />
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
  const hour = hours[service.slug];
  return (
    <>
      <section
        className={styles.serviceHero}
        data-hour={hour}
        data-cta-zone
        data-section="Service hero"
      >
        <Valley hour={hour} priority />
        <div>
          <p>
            <Link href={to.section("services")}>Services</Link> / {service.name}
          </p>
          <h1>{service.headline}</h1>
          <Link
            href={to.contact(service.slug)}
            className={hour === "night" ? styles.buttonLight : styles.button}
          >
            Start a project <ArrowRight aria-hidden size={20} />
          </Link>
        </div>
      </section>

      <div className={styles.daylight}>
        <section className={styles.letter} data-section="Introduction">
          <p>{service.intro}</p>
          <h2>You might be here because</h2>
          <ul>
            {service.fits.map((fit) => (
              <li key={fit}>{fit}</li>
            ))}
          </ul>
        </section>

        <section className={styles.includes} data-section="What's included">
          <h2>What we’d take on</h2>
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
            <div className={styles.pane} />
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

        <section className={styles.others} data-section="Other services">
          <h2 className="sr-only">Other services</h2>
          {services
            .filter((other) => other.slug !== service.slug)
            .map((other) => (
              <Link key={other.slug} href={to.service(other.slug)}>
                {other.name}
              </Link>
            ))}
        </section>
      </div>
      <Closing service={service.slug} />
    </>
  );
}

function Contact({ service }: { service: ServiceSlug | undefined }) {
  return (
    <section className={styles.contact} data-section="Contact">
      <Valley hour="morning" priority />
      <div>
        <h1>What’s eating your time?</h1>
        <p className={styles.lead}>Describe an ordinary day. We’ll take it from there.</p>
        <EnquiryForm key={service} direction="horizon" service={service} />
      </div>
    </section>
  );
}

export const horizon = { Shell, Home, ServicePage, Contact };
