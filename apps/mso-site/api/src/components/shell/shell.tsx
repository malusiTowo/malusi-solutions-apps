import { contentFor, uiFor } from "@mso-site/core/content";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AnalyticsConsent, AnalyticsSettings } from "~/components/analytics/consent";
import { ContactDetails } from "~/components/contact/contact-details";
import type { Locale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import { contactPath, servicePath } from "~/lib/routes";
import { analyticsAvailable, previewMode } from "~/lib/site";
import { LanguageSwitcher } from "./language-switcher";
import { MobileMenu } from "./mobile-menu";
import { NavLinks } from "./nav-links";
import styles from "./shell.module.css";
import { StickyCta } from "./sticky-cta";

export function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const ui = uiFor(locale);
  const { company, services } = contentFor(locale);
  return (
    <>
      <a href="#main" className={styles.skip}>
        {ui.shell.skipToContent}
      </a>
      {previewMode && (
        <p className={styles.ribbon} role="note">
          {ui.shell.previewRibbon}
        </p>
      )}
      <header className={styles.header}>
        <Link href={localizedPath(locale, "/")} className={styles.wordmark}>
          {company.name}
        </Link>
        <nav aria-label={ui.shell.mainNav} className={styles.nav}>
          <NavLinks locale={locale} />
        </nav>
        <div className={styles.langsDesktop}>
          <Suspense fallback={null}>
            <LanguageSwitcher locale={locale} label={ui.languageSwitcher.label} compact />
          </Suspense>
        </div>
        <Link href={contactPath(locale)} className={styles.headerCta} data-cta="header">
          {ui.cta.startProject}
        </Link>
        <MobileMenu locale={locale} />
      </header>
      <main id="main" tabIndex={-1} className={styles.wall}>
        {children}
      </main>
      <footer className={styles.footer}>
        <p className={styles.footerName}>{company.name}</p>
        <ul>
          {services.map((service) => (
            <li key={service.slug}>
              <Link href={servicePath(locale, service.slug)}>{service.name}</Link>
            </li>
          ))}
        </ul>
        <ul>
          <li>
            <Link href={localizedPath(locale, "/privacy")}>{ui.shell.privacyPolicy}</Link>
          </li>
          <li>
            <Link href={localizedPath(locale, "/legal")}>{ui.shell.legalNotice}</Link>
          </li>
          {analyticsAvailable && <AnalyticsSettings label={ui.shell.analyticsChoice} />}
        </ul>
        <ContactDetails locale={locale} />
      </footer>
      <StickyCta locale={locale} label={ui.cta.startProject} />
      {analyticsAvailable && (
        <AnalyticsConsent
          locale={locale}
          labels={{
            bannerLabel: ui.analytics.bannerLabel,
            prompt: ui.analytics.prompt,
            granted: ui.analytics.granted,
            denied: ui.analytics.denied,
            privacy: ui.shell.privacyPolicy,
          }}
        />
      )}
    </>
  );
}
