import type { ServiceSlug } from "@mso-site/core/content";
import { StartProject } from "~/components/cta-link";
import { ToyPit } from "~/components/toys/toy-pit";
import styles from "./closing.module.css";

/** Ends every page that isn't the contact form. */
export function Closing({ service }: { service?: ServiceSlug }) {
  return (
    <section className={styles.closing} data-cta-zone>
      <div>
        <h2>Got a piece that doesn’t fit?</h2>
        <p>Tell us which one. We’ll work out what goes there.</p>
        <StartProject placement="closing" {...(service === undefined ? {} : { service })} />
      </div>
      <ToyPit count={6} className={styles.pit} />
    </section>
  );
}
