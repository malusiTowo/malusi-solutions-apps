import { copyText, type LegalDocument } from "@mso-site/core/content";
import { Copy, DraftNote } from "~/components/copy";
import styles from "./legal-document.module.css";
import { PageHead } from "./page-head";

export function LegalPage({ document, lead }: { document: LegalDocument; lead: string }) {
  return (
    <>
      <PageHead title={document.title} lead={lead} />
      <section className={styles.document}>
        <DraftNote of="legal" />
        {document.sections.map(({ heading, body }) => (
          <div key={heading}>
            <h2>{heading}</h2>
            {body.map((paragraph) => (
              <p key={copyText(paragraph)}>
                <Copy value={paragraph} hint />
              </p>
            ))}
          </div>
        ))}
      </section>
    </>
  );
}
