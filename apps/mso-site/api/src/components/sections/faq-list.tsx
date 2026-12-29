import { type Faq, faqs } from "@mso-site/core/content";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Copy } from "~/components/copy";
import styles from "./faq-list.module.css";

const List = ({ items }: { items: readonly Faq[] }) => (
  <div className={styles.list}>
    {items.map(({ id, question, answer }) => (
      <details key={id}>
        <summary>
          {question} <ChevronDown aria-hidden size={24} strokeWidth={3} />
        </summary>
        <p>
          <Copy value={answer} hint />
        </p>
      </details>
    ))}
  </div>
);

const PREVIEWED = 4;

export function FaqPreview() {
  return (
    <section className={`${styles.faq} ${styles.preview}`}>
      <div className={styles.head}>
        <h2>Good questions</h2>
        <Link href="/faq">All {faqs.length} questions</Link>
      </div>
      <List items={faqs.slice(0, PREVIEWED)} />
    </section>
  );
}

export function FaqAll() {
  return (
    <section className={styles.faq}>
      <h2 className="sr-only">Questions and answers</h2>
      <List items={faqs} />
    </section>
  );
}
