import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { env } from "~/env";
import { directions, paths } from "~/prototype/directions";
import { prototypesEnabled } from "~/prototype/gate";
import styles from "./index.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Malusi Solutions — compare visual directions (prototype)",
};

export default function DirectionIndex() {
  if (!prototypesEnabled(env)) notFound();
  return (
    <main className={styles.root}>
      <header>
        <h1>Three directions for the Malusi Solutions website</h1>
        <p>
          The words are the same in spirit; the layout, type and mood are not. Open one, then switch
          between them from the bar at the top. You stay on the same page.
        </p>
      </header>
      <ol>
        {directions.map((direction, index) => {
          const to = paths(direction.slug);
          return (
            <li key={direction.slug} data-direction={direction.slug}>
              <Link href={to.home} className={styles.open}>
                <h2>
                  {index + 1}. {direction.name}
                </h2>
              </Link>
              <p>
                <strong>{direction.basis}.</strong> {direction.summary}
              </p>
              <p className={styles.pages}>
                <Link href={to.home}>Home</Link>
                <Link href={to.service("ai-automation")}>Service page</Link>
                <Link href={to.contact()}>Contact form</Link>
              </p>
            </li>
          );
        })}
      </ol>
      <p>
        Text in [square brackets] is a placeholder for content still to be supplied. The contact
        form checks answers but sends nothing.
      </p>
    </main>
  );
}
