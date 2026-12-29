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
import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { navItems, paths } from "~/prototype/directions";
import { EnquiryForm } from "~/prototype/enquiry/enquiry-form";
import { MobileMenu } from "~/prototype/mobile-menu";
import { DraftNote, Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { StickyCta } from "~/prototype/sticky-cta";
import styles from "./still.module.css";

const to = paths("still");

const photographs: Record<ServiceSlug, string> = {
  "mobile-apps": "Two palm-sized pieces of smoked green glass, one standing and one lying flat",
  "web-apps": "Four sheets of ribbed glass standing one behind another in front of a walnut block",
  "ai-automation":
    "Scattered steel ball bearings gathering into a groove and leaving in a single line",
  "bespoke-systems": "Two walnut blocks with matching joints, about to slide together",
};

function Photograph({
  service,
  sizes,
  priority = false,
}: {
  service: ServiceSlug;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={`/still/${service}.webp`}
      alt={photographs[service]}
      width={1152}
      height={864}
      sizes={sizes}
      priority={priority}
    />
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.root}>
      <header className={styles.rail} data-section="Header">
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
        <Link href={to.contact()} className={styles.railCta}>
          Start a project
        </Link>
        <MobileMenu direction="still" className={styles.menu} />
      </header>
      <div className={styles.room}>
        <main id="main">{children}</main>
        <footer className={styles.footer} data-section="Footer">
          <ul>
            {services.map((service) => (
              <li key={service.slug}>
                <Link href={to.service(service.slug)}>{service.name}</Link>
              </li>
            ))}
          </ul>
          <ul>
            {[company.email, company.phone, company.location, company.privacyPolicy].map(
              (value) => (
                <li key={value.label}>
                  <Placeholder value={value} />
                </li>
              ),
            )}
          </ul>
        </footer>
      </div>
      <StickyCta href={to.contact()} className={styles.sticky} />
    </div>
  );
}

/** An empty frame is an honest picture of work that hasn't been supplied yet. */
function Frame({ slot }: { slot: WorkSlot }) {
  return (
    <article className={styles.frame}>
      <div className={styles.mat}>
        <h3>
          <Placeholder value={slot.project} />
        </h3>
      </div>
      <div className={styles.placard}>
        <p>
          <Placeholder value={slot.client} />
        </p>
        <p>{findService(slot.service)?.name}</p>
        <p>
          <PlaceholderBlock value={slot.outcome} />
        </p>
      </div>
    </article>
  );
}

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <Photograph service="bespoke-systems" sizes="(min-width: 1000px) 85vw, 100vw" />
      <div>
        <h2>Let’s see how it fits together.</h2>
        <Link href={to.contact(service)} className={styles.button}>
          Start a project
        </Link>
      </div>
    </section>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <div>
          <h1>Carefully made software for everyday work.</h1>
          <p className={styles.lead}>
            Mobile apps, web apps, AI automation and bespoke systems, designed and built around how
            you already work.
          </p>
          <p className={styles.actions}>
            <Link href={to.contact()} className={styles.button}>
              Start a project
            </Link>
            <Link href={to.section("work")}>See selected work</Link>
          </p>
        </div>
        <Image
          src="/still/hero.webp"
          alt="Smoked glass, ribbed glass, a line of steel bearings and a walnut joint set out along a stone ledge"
          width={1280}
          height={720}
          sizes="(min-width: 1000px) 85vw, 160vw"
          priority
        />
      </section>

      <section id="services" className={styles.services} data-section="Services">
        <h2>What we make</h2>
        {services.map((service) => (
          <article key={service.slug}>
            <Link href={to.service(service.slug)} tabIndex={-1} aria-hidden>
              <Photograph service={service.slug} sizes="(min-width: 1000px) 45vw, 100vw" />
            </Link>
            <h3>
              <Link href={to.service(service.slug)}>{service.name}</Link>
            </h3>
            <p>{service.summary}</p>
          </article>
        ))}
        <DraftNote>Draft service descriptions</DraftNote>
      </section>

      <section id="work" className={styles.work} data-section="Selected work">
        <h2>Selected work</h2>
        <div>
          {work.map((slot) => (
            <Frame key={slot.id} slot={slot} />
          ))}
        </div>
      </section>

      <section id="process" className={styles.process} data-section="Process">
        <Photograph service="ai-automation" sizes="(min-width: 1000px) 85vw, 100vw" />
        <h2>How it comes together</h2>
        <ol>
          {processSteps.map((step) => (
            <li key={step.name}>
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
              <Placeholder value={item.person} />
              <br />
              <Placeholder value={item.role} />
            </figcaption>
          </figure>
        ))}
      </section>

      <section id="faq" className={styles.faq} data-section="FAQ">
        <h2>Before we begin</h2>
        <div>
          {faqs.map((faq) => (
            <details key={faq.id}>
              <summary>
                {faq.question} <Plus aria-hidden size={22} strokeWidth={1.25} />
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
      <div className={styles.spread}>
        <div className={styles.plate} data-section="Photograph">
          <Photograph service={service.slug} sizes="(min-width: 1000px) 50vw, 100vw" priority />
        </div>
        <div className={styles.text}>
          <section data-cta-zone data-section="Service hero">
            <p className={styles.crumb}>
              <Link href={to.section("services")}>What we make</Link> / {service.name}
            </p>
            <h1>{service.headline}</h1>
            <p className={styles.lead}>{service.intro}</p>
            <Link href={to.contact(service.slug)} className={styles.button}>
              Start a project
            </Link>
          </section>
          <section data-section="Good fit">
            <h2>It suits you if</h2>
            <ul>
              {service.fits.map((fit) => (
                <li key={fit}>{fit}</li>
              ))}
            </ul>
          </section>
          <section data-section="What's included">
            <h2>What it involves</h2>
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
        </div>
      </div>

      {related !== undefined && (
        <section className={styles.related} data-section="Related work">
          <h2>Related work</h2>
          <Frame slot={related} />
        </section>
      )}

      <section className={styles.others} data-section="Other services">
        <h2 className="sr-only">Other services</h2>
        <ul>
          {services
            .filter((other) => other.slug !== service.slug)
            .map((other) => (
              <li key={other.slug}>
                <Link href={to.service(other.slug)}>{other.name}</Link>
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
        <h1>Tell us about the work.</h1>
        <p className={styles.lead}>
          What it is, who does it, and where it gets difficult. A few sentences are plenty.
        </p>
        <Photograph
          service={service ?? "mobile-apps"}
          sizes="(min-width: 1000px) 35vw, 100vw"
          priority
        />
      </div>
      <EnquiryForm key={service} direction="still" service={service} />
    </section>
  );
}

export const still = { Shell, Home, ServicePage, Contact };
