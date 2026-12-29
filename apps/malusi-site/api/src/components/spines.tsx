import type { Site } from "@malusi-site/core/content";
import Link from "next/link";
import { categoryPath } from "~/lib/routes";
import { iconFor, sleeveStyle } from "~/theme/crate";
import styles from "./spines.module.css";

/** The other records, seen from their spines. */
export function Spines({ site, except }: { site: Site; except?: string }) {
  return (
    <nav className={styles.spines} aria-label="Categories">
      <ul>
        {site.categories.map((category, index) =>
          category.slug === except ? null : (
            <li key={category.slug} style={sleeveStyle(iconFor(category, index))}>
              <Link href={categoryPath(category.slug)}>{category.title}</Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
