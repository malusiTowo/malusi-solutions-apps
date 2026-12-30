import { copyText, type LegalDocument } from "@mso-site/core/content";
import { Copy, DraftNote } from "~/components/copy";
import type { Locale } from "~/lib/i18n";
import styles from "./legal-document.module.css";
import { PageHead } from "./page-head";

export function LegalPage({
  locale,
  document,
  lead,
}: {
  locale: Locale;
  document: LegalDocument;
  lead: string;
}) {
  return (
    <>
      <PageHead title={document.title} lead={lead} />
      <section className={styles.document}>
        <DraftNote of="legal" locale={locale} />
        {document.sections.map(({ heading, body }) => (
          <div key={heading}>
            <h2>{heading}</h2>
            {body.map((paragraph) => (
              <p key={copyText(paragraph, locale)}>
                <Copy value={paragraph} hint locale={locale} />
              </p>
            ))}
          </div>
        ))}
      </section>
    </>
  );
}
