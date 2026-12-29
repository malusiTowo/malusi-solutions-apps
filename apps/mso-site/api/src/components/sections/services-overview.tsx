import { findService } from "@mso-site/core/content";
import { DraftNote } from "~/components/copy";
import { ServiceTile } from "./service-tile";
import styles from "./services-overview.module.css";

/** The order the wall of tiles is laid out for: one wide, two uneven, one full width. */
const wall = ["ai-automation", "mobile-apps", "web-apps", "bespoke-systems"] as const;

export function ServicesOverview() {
  return (
    <section className={styles.services}>
      <div className={styles.note}>
        <h2>What shall we make?</h2>
        <DraftNote of="services" />
      </div>
      {wall.map((slug) => {
        const service = findService(slug);
        return service && <ServiceTile key={slug} service={service} />;
      })}
    </section>
  );
}
