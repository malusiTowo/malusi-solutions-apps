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
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { paths } from "~/prototype/directions";
import { EnquiryForm } from "~/prototype/enquiry/enquiry-form";
import { MobileMenu } from "~/prototype/mobile-menu";
import { DraftNote, Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { StickyCta } from "~/prototype/sticky-cta";
import { OpeningSentence } from "./opening-sentence";
import styles from "./studio.module.css";

const to = paths("studio");

const illustrations: Record<ServiceSlug, string> = {
  "ai-automation":
    "Cut-paper illustration: loose scraps pour into a funnel and come out as a tidy row of discs",
  "mobile-apps": "Cut-paper illustration: three pocket-sized cards joined by a looping ribbon",
  "web-apps": "Cut-paper illustration: steps leading through a series of open frames to a sun",
  "bespoke-systems": "Cut-paper illustration: odd-shaped blocks fitted together into an arch",
};

function Illustration({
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
      src={`/studio/${service}.webp`}
      alt={illustrations[service]}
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
      <header className={styles.header} data-section="Header">
        <nav aria-label="Main" className={styles.nav}>
          <Link href={to.section("work")}>Work</Link>
          <Link href={to.section("services")}>Services</Link>
          <Link href={to.section("process")}>Process</Link>
          <Link href={to.section("faq")}>FAQ</Link>
        </nav>
        <Link href={to.home} className={styles.wordmark}>
          {company.name}
        </Link>
        <Link href={to.contact()} className={styles.headerCta}>
          Start a project
        </Link>
        <MobileMenu direction="studio" className={styles.menu} />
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
      <h2>Shall we talk it through?</h2>
      <p>Tell us what's getting in the way. You don't need a specification to start.</p>
      <Link href={to.contact(service)} className={styles.button}>
        Start a project <ArrowRight aria-hidden size={20} />
      </Link>
    </section>
  );
}

function Home() {
  return (
    <>
      <section className={styles.hero} data-cta-zone data-section="Hero">
        <div className={styles.heroCopy}>
          <h1>Tell us what slows you down. We'll build what fixes it.</h1>
          <p className={styles.lead}>
            We design and build mobile apps, web apps, AI automation and bespoke systems.
          </p>
          <OpeningSentence />
        </div>
        <div className={styles.heroArt}>
          <Illustration service="ai-automation" sizes="(min-width: 960px) 62vw, 100vw" priority />
        </div>
      </section>

      <section id="work" className={styles.work} data-section="Selected work">
        <h2>Work, told as stories</h2>
        {work.map((slot) => (
          <article key={slot.id}>
            <Link
              href={to.service(slot.service)}
              tabIndex={-1}
              aria-hidden
              className={styles.workArt}
            >
              <Illustration
                service={slot.service === "ai-automation" ? "bespoke-systems" : slot.service}
                sizes="(min-width: 960px) 58vw, 100vw"
              />
            </Link>
            <div>
              <h3>
                <Placeholder value={slot.project} />
              </h3>
              <p className={styles.byline}>
                For <Placeholder value={slot.client} />.{" "}
                <Link href={to.service(slot.service)}>{findService(slot.service)?.name}</Link>
              </p>
              <h4>The problem</h4>
              <p>
                <PlaceholderBlock value={slot.brief} />
              </p>
              <h4>What changed</h4>
              <p>
                <PlaceholderBlock value={slot.outcome} />
              </p>
            </div>
          </article>
        ))}
      </section>

      <section id="services" className={styles.services} data-section="Services">
        <h2>What we make</h2>
        <ul>
          {services.map((service) => (
            <li key={service.slug}>
              <Link href={to.service(service.slug)}>
                <span className={styles.serviceName}>{service.name}</span>
                <span>{service.summary}</span>
                <Image
                  src={`/studio/${service.slug}.webp`}
                  alt=""
                  width={1152}
                  height={864}
                  sizes="220px"
                />
              </Link>
            </li>
          ))}
        </ul>
        <DraftNote>Draft service descriptions</DraftNote>
      </section>

      <section id="process" className={styles.process} data-section="Process">
        <h2>How it goes, start to finish</h2>
        <div>
          <p className={styles.story}>
            {processSteps.map((step) => (
              <span key={step.name}>
                <strong>{step.name}.</strong> {step.detail}{" "}
              </span>
            ))}
          </p>
          <DraftNote>Draft process</DraftNote>
        </div>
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
        <h2>Questions people ask first</h2>
        <dl>
          {faqs.map((faq) => (
            <div key={faq.id}>
              <dt>{faq.question}</dt>
              <dd>
                <PlaceholderBlock value={faq.answer} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <Closing />
    </>
  );
}

function ServicePage({ service }: { service: Service }) {
  const related = work.find((slot) => slot.service === service.slug) ?? work[0];
  const others = services.filter((other) => other.slug !== service.slug);
  return (
    <>
      <section
        className={styles.serviceHero}
        data-service={service.slug}
        data-cta-zone
        data-section="Service hero"
      >
        <Illustration service={service.slug} sizes="100vw" priority />
        <div>
          <p>
            <Link href={to.section("services")}>What we make</Link> / {service.name}
          </p>
          <h1>{service.headline}</h1>
          <Link href={to.contact(service.slug)} className={styles.button}>
            Start a project <ArrowRight aria-hidden size={20} />
          </Link>
        </div>
      </section>

      <section className={styles.essay} data-section="Introduction">
        <p className={styles.intro}>{service.intro}</p>
        <aside>
          <h2>You might recognise this</h2>
          <ul>
            {service.fits.map((fit) => (
              <li key={fit}>{fit}</li>
            ))}
          </ul>
        </aside>
      </section>

      <section className={styles.includes} data-section="What's included">
        <h2>What we'd do together</h2>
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
          <blockquote>
            <PlaceholderBlock value={related.outcome} />
          </blockquote>
        </section>
      )}

      <section className={styles.others} data-section="Other services">
        <h2>Also from the studio</h2>
        <ul>
          {others.map((other) => (
            <li key={other.slug}>
              <Link href={to.service(other.slug)}>
                <Image
                  src={`/studio/${other.slug}.webp`}
                  alt=""
                  width={1152}
                  height={864}
                  sizes="(min-width: 768px) 30vw, 100vw"
                />
                {other.name}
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
        <h1>Hello. What's on your mind?</h1>
        <p className={styles.lead}>
          Write it the way you'd say it. A rough idea is enough to start.
        </p>
        <Image
          src={`/studio/${service ?? "ai-automation"}.webp`}
          alt=""
          width={1152}
          height={864}
          sizes="(min-width: 960px) 40vw, 100vw"
          priority
          data-blend={service === undefined || service === "ai-automation"}
        />
      </div>
      <EnquiryForm key={service} direction="studio" service={service} />
    </section>
  );
}

export const studio = { Shell, Home, ServicePage, Contact };
