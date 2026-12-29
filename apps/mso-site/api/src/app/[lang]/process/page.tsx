import { contentFor, uiFor } from "@mso-site/core/content";
import { DraftNote } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";
import styles from "./process.module.css";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/process",
    title: ui.metadata.processTitle,
    description: ui.metadata.processDescription,
  });
}

export default async function ProcessPage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { processSteps } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <>
      <PageHead tone="pink" title={ui.process.pageTitle} lead={ui.process.pageLead}>
        <StartProject locale={locale} placement="process-head" />
        <DraftNote of="process" locale={locale} />
      </PageHead>
      <ol className={styles.steps}>
        {processSteps.map((step) => (
          <li key={step.name}>
            <h2>{step.name}</h2>
            <div>
              <p>
                <strong>{step.summary}</strong>
              </p>
              <p>{step.detail}</p>
              <p className={styles.result}>
                <span>{ui.process.resultPrefix}</span> {step.result}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <Closing locale={locale} />
    </>
  );
}
