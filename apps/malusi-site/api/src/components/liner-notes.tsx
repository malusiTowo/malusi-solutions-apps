import type { Profile } from "@malusi-site/core/content";
import { AnalyticsSettings } from "./analytics-consent";
import { ExternalLink } from "./external-link";
import styles from "./liner-notes.module.css";

/** The footer: the name again, and where else to find it. */
export function LinerNotes({ profile: { name, socialLinks } }: { profile: Profile }) {
  return (
    <footer className={styles.liner}>
      <p className={styles.name}>{name}</p>
      <ul>
        {socialLinks.map((link) => (
          <li key={link.label}>
            <ExternalLink {...link} />
          </li>
        ))}
        <AnalyticsSettings />
      </ul>
    </footer>
  );
}
