import type { Item } from "@malusi-site/core/content";
import type { CSSProperties } from "react";
import { ratioOf } from "~/lib/ratio";
import { toRows } from "~/lib/rows";
import { Disc } from "./disc";
import { ItemDetails, ItemTitle } from "./item-details";
import { Picture } from "./picture";
import styles from "./rack.module.css";

/** How many picture heights fit across a row, give or take. */
const ROW_WIDTH = 3.4;

/** Pictures hung in rows of equal height, each with its record slipping out. */
export function Rack({ items }: { items: ReadonlyArray<Item> }) {
  return (
    <div className={styles.rack}>
      {toRows(items, ROW_WIDTH).map((row) => (
        <ul key={row[0]?.id}>
          {row.map((item) => (
            <li key={item.id} id={item.id} style={{ "--ratio": ratioOf(item) } as CSSProperties}>
              <div className={styles.album}>
                <Disc className={styles.slide} />
                <Picture
                  image={item.image}
                  className={styles.print}
                  sizes="(min-width: 800px) 50vw, 90vw"
                />
              </div>
              <h2>
                <ItemTitle item={item} />
              </h2>
              <ItemDetails item={item} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
