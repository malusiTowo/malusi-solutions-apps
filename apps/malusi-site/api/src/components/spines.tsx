import type { Site } from "@malusi-site/core/content";
import Link from "next/link";
import { categoryPath } from "~/lib/routes";
import { sleeveStyle } from "~/theme/crate";
import styles from "./spines.module.css";

/** The other records, seen from their spines. */
export function Spines({ site, except }: { site: Site; except?: string }) {
  return (
    <nav className={styles.spines} aria-label="Categories">
      <ul>
        {site.categories
          .filter(({ slug }) => slug !== except)
          .map(({ slug, icon, title }) => (
            <li key={slug} style={sleeveStyle(icon)}>
              <Link href={categoryPath(slug)}>{title}</Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
