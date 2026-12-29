import type { CategoryIcon } from "@malusi-site/core/content";
import Link from "next/link";
import type { ReactNode } from "react";
import { Cover } from "./cover";
import { Disc } from "./disc";
import styles from "./gatefold.module.css";

/** The top of every page but home: an opened sleeve, with its title and its artwork. */
export function Gatefold({
  owner,
  title,
  icon,
  children,
}: {
  owner: string;
  title: string;
  icon: CategoryIcon;
  children: ReactNode;
}) {
  return (
    <header className={styles.gatefold}>
      <div className={styles.notes}>
        <Link href="/" className={styles.home}>
          {owner}
          <span className="sr-only">, home</span>
        </Link>
        <h1>{title}</h1>
        {children}
      </div>
      <div className={styles.art}>
        <Disc className={styles.record} />
        <Cover icon={icon} className={styles.cover} />
      </div>
    </header>
  );
}
