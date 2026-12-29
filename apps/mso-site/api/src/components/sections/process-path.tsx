import { contentFor, uiFor } from "@mso-site/core/content";
import Link from "next/link";
import { DraftNote } from "~/components/copy";
import type { Locale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import styles from "./process-path.module.css";

export function ProcessPath({ locale }: { locale: Locale }) {
  const { processSteps } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <section className={styles.process}>
      <h2>{ui.processPath.heading}</h2>
      <div className={styles.path}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden>
          <path d="M0 18C100 18 100 82 300 82S400 18 500 18s100 64 200 64 200-64 300-64" />
        </svg>
        <ol>
          {processSteps.map((step) => (
            <li key={step.name}>
              <h3>{step.name}</h3>
              <p>{step.summary}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className={styles.foot}>
        <Link href={localizedPath(locale, "/process")}>{ui.processPath.detailLink}</Link>
        <DraftNote of="process" locale={locale} />
      </div>
    </section>
  );
}
