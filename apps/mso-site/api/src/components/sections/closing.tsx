import type { ServiceSlug } from "@mso-site/core/content";
import { uiFor } from "@mso-site/core/content";
import { StartProject } from "~/components/cta-link";
import { ToyPit } from "~/components/toys/toy-pit";
import type { Locale } from "~/lib/i18n";
import styles from "./closing.module.css";

/** Ends every page that isn't the contact form. */
export function Closing({ locale, service }: { locale: Locale; service?: ServiceSlug }) {
  const ui = uiFor(locale);
  return (
    <section className={styles.closing} data-cta-zone>
      <div>
        <h2>{ui.closing.heading}</h2>
        <p>{ui.closing.text}</p>
        <StartProject
          locale={locale}
          placement="closing"
          {...(service === undefined ? {} : { service })}
        />
      </div>
      <ToyPit count={6} className={styles.pit} />
    </section>
  );
}
