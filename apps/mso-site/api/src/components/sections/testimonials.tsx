import { testimonials } from "@mso-site/core/content";
import { Copy } from "~/components/copy";
import styles from "./testimonials.module.css";

export function Testimonials() {
  if (testimonials.length === 0) return null;
  return (
    <section className={styles.quotes}>
      <h2 className="sr-only">What clients say</h2>
      {testimonials.map(({ id, quote, person, role }) => (
        <figure key={id}>
          <blockquote>
            <Copy value={quote} hint />
          </blockquote>
          <figcaption>
            <Copy value={person} />, <Copy value={role} />
          </figcaption>
        </figure>
      ))}
    </section>
  );
}
