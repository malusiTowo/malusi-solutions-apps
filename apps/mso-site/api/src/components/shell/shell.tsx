import { company, services } from "@mso-site/core/content";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnalyticsConsent, AnalyticsSettings } from "~/components/analytics/consent";
import { ContactDetails } from "~/components/contact/contact-details";
import { contactPath, servicePath } from "~/lib/routes";
import { analyticsAvailable, previewMode } from "~/lib/site";
import { MobileMenu } from "./mobile-menu";
import { NavLinks } from "./nav-links";
import styles from "./shell.module.css";
import { StickyCta } from "./sticky-cta";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      {previewMode && (
        <p className={styles.ribbon} role="note">
          Private preview with placeholder content. The contact form is a demo: it checks your
          answers, then stores and sends nothing.
        </p>
      )}
      <header className={styles.header}>
        <Link href="/" className={styles.wordmark}>
          {company.name}
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          <NavLinks />
        </nav>
        <Link href={contactPath()} className={styles.headerCta} data-cta="header">
          Start a project
        </Link>
        <MobileMenu />
      </header>
      <main id="main" tabIndex={-1} className={styles.wall}>
        {children}
      </main>
      <footer className={styles.footer}>
        <p className={styles.footerName}>{company.name}</p>
        <ul>
          {services.map((service) => (
            <li key={service.slug}>
              <Link href={servicePath(service.slug)}>{service.name}</Link>
            </li>
          ))}
        </ul>
        <ul>
          <li>
            <Link href="/privacy">Privacy policy</Link>
          </li>
          <li>
            <Link href="/legal">Legal notice</Link>
          </li>
          {analyticsAvailable && <AnalyticsSettings />}
        </ul>
        <ContactDetails />
      </footer>
      <StickyCta />
      {analyticsAvailable && <AnalyticsConsent />}
    </>
  );
}
