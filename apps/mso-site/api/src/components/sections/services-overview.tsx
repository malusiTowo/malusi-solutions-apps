import { contentFor, findServiceFor, uiFor } from "@mso-site/core/content";
import { DraftNote } from "~/components/copy";
import type { Locale } from "~/lib/i18n";
import { ServiceTile } from "./service-tile";
import styles from "./services-overview.module.css";

/** The order the wall of tiles is laid out for: one wide, two uneven, one full width. */
const wall = ["ai-automation", "mobile-apps", "web-apps", "bespoke-systems"] as const;

export function ServicesOverview({ locale }: { locale: Locale }) {
  const ui = uiFor(locale);
  return (
    <section className={styles.services}>
      <div className={styles.note}>
        <h2>{ui.servicesOverview.heading}</h2>
        <DraftNote of="services" locale={locale} />
      </div>
      {wall.map((slug) => {
        const service = findServiceFor(locale, slug);
        return service && <ServiceTile key={slug} locale={locale} service={service} />;
      })}
    </section>
  );
}
