import { contentFor, type Faq, uiFor } from "@mso-site/core/content";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Copy } from "~/components/copy";
import type { Locale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import styles from "./faq-list.module.css";

const List = ({ items, locale }: { items: readonly Faq[]; locale: Locale }) => (
  <div className={styles.list}>
    {items.map(({ id, question, answer }) => (
      <details key={id}>
        <summary>
          {question} <ChevronDown aria-hidden size={24} strokeWidth={3} />
        </summary>
        <div>
          {answer.map((part, index) => (
            <p key={typeof part === "string" ? part : `${part.label}-${index}`}>
              <Copy value={part} hint locale={locale} />
            </p>
          ))}
        </div>
      </details>
    ))}
  </div>
);

const PREVIEWED = 4;

export function FaqPreview({ locale }: { locale: Locale }) {
  const { faqs } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <section className={`${styles.faq} ${styles.preview}`}>
      <div className={styles.head}>
        <h2>{ui.faq.previewHeading}</h2>
        <Link href={localizedPath(locale, "/faq")}>{ui.faq.allQuestions(faqs.length)}</Link>
      </div>
      <List items={faqs.slice(0, PREVIEWED)} locale={locale} />
    </section>
  );
}

export function FaqAll({ locale }: { locale: Locale }) {
  const { faqs } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <section className={styles.faq}>
      <h2 className="sr-only">{ui.faq.srOnly}</h2>
      <List items={faqs} locale={locale} />
    </section>
  );
}
