import type { Item } from "@malusi-site/core/content";
import { ExternalLink } from "./external-link";
import styles from "./item-details.module.css";

/** An item's title, linked once it has somewhere to go. */
export function ItemTitle({ item }: { item: Item }) {
  return <ExternalLink label={item.title} url={item.url} />;
}

/** Everything an item says below its title. */
export function ItemDetails({ item: { summary, date, tags = [], links = [] } }: { item: Item }) {
  const facts = [...(date === undefined ? [] : [date]), ...tags];
  if (summary === undefined && facts.length === 0 && links.length === 0) return null;
  return (
    <div className={styles.details}>
      {summary !== undefined && <p dir="auto">{summary}</p>}
      {facts.length > 0 && <p dir="auto">{facts.join(" · ")}</p>}
      {links.length > 0 && (
        <ul className={styles.links}>
          {links.map((link, index) => (
            <li key={index}>
              <ExternalLink {...link} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
