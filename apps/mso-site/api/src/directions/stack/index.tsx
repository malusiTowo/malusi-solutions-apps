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
import { LayerStack } from "./layer-stack";
import { LayerTour } from "./layer-tour";
import styles from "./stack.module.css";
import { StackHero } from "./stack-hero";
import { WorkRail } from "./work-rail";

const to = paths("stack");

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
        <MobileMenu direction="stack" className={styles.menu} />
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
          <li>
            <Placeholder value={company.email} />
          </li>
          <li>
            <Placeholder value={company.phone} />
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

function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone data-section="Final call to action">
      <h2>What should we build first?</h2>
      <Link href={to.contact(service)} className={styles.button}>
        Start a project <ArrowRight aria-hidden size={20} />
      </Link>
    </section>
  );
}

function Home() {
  return (
    <>
      <StackHero />

      <section id="services" className={styles.services} data-section="Services">
        <h2>Take one layer, or all four.</h2>
        <LayerTour />
        <DraftNote>Draft service descriptions</DraftNote>
      </section>

      <WorkRail />

      <section id="process" className={styles.process} data-section="Process">
        <h2 className="sr-only">How a project runs</h2>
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
        <h2>Before you ask</h2>
        <div>
          {faqs.map((faq) => (
            <details key={faq.id}>
              <summary>
                {faq.question} <ChevronDown aria-hidden size={24} />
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
    <div data-layer={service.slug} className={styles.service}>
      <section className={styles.serviceHero} data-cta-zone data-section="Service hero">
        <div>
          <p>
            <Link href={to.section("services")}>Services</Link> / {service.name}
          </p>
          <h1>{service.headline}</h1>
          <div className={styles.actions}>
            <Link href={to.contact(service.slug)} className={styles.buttonDark}>
              Start a project <ArrowRight aria-hidden size={20} />
            </Link>
          </div>
        </div>
        <LayerStack active={service.slug} className={styles.serviceStack} />
      </section>

      <section className={styles.fits} data-section="Good fit">
        <p>{service.intro}</p>
        <div>
          <h2>This is your layer if</h2>
          <ul>
            {service.fits.map((fit) => (
              <li key={fit}>{fit}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.includes} data-section="What's included">
        <h2>What goes into it</h2>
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
          <LayerStack only={related.service} />
          <div>
            <h2>
              <Placeholder value={related.project} />
            </h2>
            <p>
              <Placeholder value={related.client} />, {findService(related.service)?.name}
            </p>
            <p>
              <PlaceholderBlock value={related.outcome} />
            </p>
          </div>
        </section>
      )}
      <Closing service={service.slug} />
    </div>
  );
}

function Contact({ service }: { service: ServiceSlug | undefined }) {
  return (
    <section className={styles.contact} data-section="Contact">
      <div>
        <h1>What should we build?</h1>
        <p className={styles.lead}>
          Describe the problem in a few lines. A rough idea is a fine place to start.
        </p>
        <LayerStack active={service} className={styles.contactStack} />
      </div>
      <EnquiryForm key={service} direction="stack" service={service} />
    </section>
  );
}

export const stack = { Shell, Home, ServicePage, Contact };
