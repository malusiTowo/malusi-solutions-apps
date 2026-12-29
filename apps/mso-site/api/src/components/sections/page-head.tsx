import type { ReactNode } from "react";
import styles from "./page-head.module.css";

/** The opening tile of every page but the ones with a hero of their own. */
export function PageHead({
  title,
  lead,
  tone = "white",
  children,
}: {
  title: string;
  lead: ReactNode;
  tone?: "white" | "yellow" | "pink";
  /** Calls to action. With any, the tile counts as one of the page's own. */
  children?: ReactNode;
}) {
  return (
    <section className={styles.head} data-cta-zone={children === undefined ? undefined : ""}>
      <div className={styles.pitch} data-tone={tone}>
        <h1>{title}</h1>
        <div>
          <p className={styles.lead}>{lead}</p>
          {children}
        </div>
      </div>
    </section>
  );
}
