import type { Item } from "@malusi-site/core/content";
import { ItemDetails, ItemTitle } from "./item-details";
import { Picture } from "./picture";
import styles from "./track-list.module.css";

/** Items printed like the back of a sleeve, split over two sides. */
export function TrackList({ items }: { items: ReadonlyArray<Item> }) {
  const half = Math.ceil(items.length / 2);
  const sides = [
    { title: "Side A", tracks: items.slice(0, half) },
    { title: "Side B", tracks: items.slice(half) },
  ].filter(({ tracks }) => tracks.length > 0);
  return (
    <div className={styles.sides}>
      {sides.map(({ title, tracks }) => (
        <section key={title}>
          <h2>{title}</h2>
          <ol>
            {tracks.map((item) => (
              <li key={item.id} id={item.id} className={styles.track}>
                <Picture image={item.image} className={styles.stamp} sizes="120px" />
                <div>
                  <h3>
                    <ItemTitle item={item} />
                  </h3>
                  <ItemDetails item={item} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
