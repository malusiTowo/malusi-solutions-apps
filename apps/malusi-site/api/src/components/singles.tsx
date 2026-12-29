import type { Site } from "@malusi-site/core/content";
import Link from "next/link";
import { itemPath } from "~/lib/routes";
import { iconFor, sleeveStyle } from "~/theme/crate";
import { Disc } from "./disc";
import styles from "./singles.module.css";

/** Featured items, each a record with its category's label. */
export function Singles({ site: { categories, featured } }: { site: Site }) {
  if (featured.length === 0) return null;
  const icons = new Map(categories.map((entry, index) => [entry.slug, iconFor(entry, index)]));
  return (
    <section className={styles.singles} aria-labelledby="singles">
      <h2 id="singles">The singles</h2>
      <ul>
        {featured.map((item) => {
          const icon = icons.get(item.categorySlug);
          return (
            <li key={item.id} style={icon && sleeveStyle(icon)}>
              <Link href={itemPath(item)} prefetch={false}>
                <Disc className={styles.single} />
                <bdi>{item.title}</bdi>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
