import type { ServiceSlug } from "@mso-site/core/content";
import { uiFor } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Locale } from "~/lib/i18n";
import { contactPath } from "~/lib/routes";
import styles from "./cta-link.module.css";

/** The site's one main action. `placement` says where it was clicked, for analytics. */
export function StartProject({
  locale,
  placement,
  service,
  label,
}: {
  locale: Locale;
  placement: string;
  service?: ServiceSlug;
  label?: string;
}) {
  const text = label ?? uiFor(locale).cta.startProject;
  return (
    <Link href={contactPath(locale, service)} className={styles.button} data-cta={placement}>
      {text} <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
    </Link>
  );
}

/** The main action beside a quieter way to keep reading. */
export function Actions({
  locale,
  placement,
  secondary,
}: {
  locale: Locale;
  placement: string;
  secondary: { readonly href: string; readonly label: string };
}) {
  return (
    <div className={styles.row}>
      <StartProject locale={locale} placement={placement} />
      <Link href={secondary.href} className={styles.quiet}>
        {secondary.label}
      </Link>
    </div>
  );
}
