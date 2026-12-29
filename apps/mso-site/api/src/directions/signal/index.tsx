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
import { DotBoard } from "./dot-board";
import type { Film } from "./films";
import { HeroBoard } from "./hero-board";
import styles from "./signal.module.css";
import { Strip } from "./strip";

const to = paths("signal");
const workFilms: readonly Film[] = ["waves", "rings", "arrows"];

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
        <MobileMenu direction="signal" className={styles.menu} />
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

function ServiceStrips({ except }: { except?: ServiceSlug }) {
  return (
    <ul className={styles.strips}>
      {services
        .filter((service) => service.slug !== except)
        .map((service) => (
          <li key={service.slug}>
            <Link href={to.service(service.slug)} aria-label={service.name}>
              <Strip film={service.slug} name={service.name} className={styles.strip} />
            </Link>
            <p>{service.summary}</p>
            <Link href={to.service(service.slug)} tabIndex={-1} aria-hidden>
              More <ArrowRight size={20} />
            </Link>
          </li>
        ))}
    </ul>
  );
}

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <DotBoard
        film="arrows"
        pitch={12}
        on="#12120f"
        off="#d3de2c"
        className={styles.closingBoard}
      />
      <h2>Where do you want it to go?</h2>
      <Link href={to.contact(service)} className={styles.buttonDark}>
        Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
      </Link>
    </section>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <HeroBoard />
        <div className={styles.heroCopy}>
          <h1>Turn slow work into working software.</h1>
          <div>
            <p className={styles.lead}>
              We design and build mobile apps, web apps, AI automation and bespoke systems.
            </p>
            <Link href={to.contact()} className={styles.button}>
              Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
            </Link>
          </div>
        </div>
      </section>

      <section id="services" className={styles.section} data-section="Services">
        <h2>Four ways to get there</h2>
        <ServiceStrips />
        <DraftNote>Draft service descriptions</DraftNote>
      </section>

      <section id="work" className={styles.section} data-section="Selected work">
        <h2>Selected work</h2>
        <div className={styles.work}>
          {work.map((slot, index) => (
            <article key={slot.id}>
              <DotBoard film={workFilms[index] ?? "waves"} pitch={9} className={styles.picture} />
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

      <section id="process" className={styles.section} data-section="Process">
        <h2>From first talk to full speed</h2>
        <div className={styles.process}>
          <DotBoard film="ramp" pitch={9} className={styles.ramp} />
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
              <Placeholder value={item.person} />
              <br />
              <Placeholder value={item.role} />
            </figcaption>
          </figure>
        ))}
      </section>

      <section id="faq" className={styles.section} data-section="FAQ">
        <h2>Before you board</h2>
        <div className={styles.faq}>
          {faqs.map((faq) => (
            <details key={faq.id}>
              <summary>
                <Plus aria-hidden size={24} strokeWidth={2.5} /> {faq.question}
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
      <section className={styles.hero} data-cta-zone data-section="Service hero">
        <HeroBoard key={service.slug} only={service.slug} />
        <div className={styles.heroCopy}>
          <div>
            <p className={styles.crumb}>
              <Link href={to.section("services")}>Services</Link> / {service.name}
            </p>
            <h1>{service.headline}</h1>
          </div>
          <div>
            <p className={styles.lead}>{service.intro}</p>
            <Link href={to.contact(service.slug)} className={styles.button}>
              Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.fits} data-section="Good fit">
        <h2>This is your stop if</h2>
        <ul>
          {service.fits.map((fit) => (
            <li key={fit}>{fit}</li>
          ))}
        </ul>
      </section>

      <section className={styles.section} data-section="What's included">
        <h2>What’s on board</h2>
        <dl className={styles.includes}>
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
          <DotBoard film="waves" pitch={9} className={styles.picture} />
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

      <section className={styles.section} data-section="Other services">
        <h2>Other routes</h2>
        <ServiceStrips except={service.slug} />
      </section>
      <Closing service={service.slug} />
    </>
  );
}

function Contact({ service }: { service: ServiceSlug | undefined }) {
  return (
    <section className={styles.contact} data-section="Contact">
      <div>
        <DotBoard film={service ?? "ai-automation"} pitch={9} className={styles.contactBoard} />
        <h1>Tell us where it’s stuck.</h1>
        <p className={styles.lead}>
          A few lines about the work and who does it. That’s enough for a first reply.
        </p>
      </div>
      <EnquiryForm key={service} direction="signal" service={service} />
    </section>
  );
}

export const signal = { Shell, Home, ServicePage, Contact };
