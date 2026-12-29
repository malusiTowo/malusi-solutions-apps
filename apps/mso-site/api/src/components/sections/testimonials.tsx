import { contentFor, uiFor } from "@mso-site/core/content";
import { Copy } from "~/components/copy";
import type { Locale } from "~/lib/i18n";
import styles from "./testimonials.module.css";

export function Testimonials({ locale }: { locale: Locale }) {
  const { testimonials } = contentFor(locale);
  if (testimonials.length === 0) return null;
  const ui = uiFor(locale);
  return (
    <section className={styles.quotes}>
      <h2 className="sr-only">{ui.testimonials.srOnly}</h2>
      {testimonials.map(({ id, quote, person, role }) => (
        <figure key={id}>
          <blockquote>
            <Copy value={quote} hint locale={locale} />
          </blockquote>
          <figcaption>
            <Copy value={person} locale={locale} />, <Copy value={role} locale={locale} />
          </figcaption>
        </figure>
      ))}
    </section>
  );
}
