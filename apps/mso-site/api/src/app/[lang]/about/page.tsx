import { contentFor, uiFor } from "@mso-site/core/content";
import { Copy, CopyBlocks } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";
import styles from "./about.module.css";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/about",
    title: ui.metadata.aboutTitle,
    description: ui.metadata.aboutDescription,
  });
}

export default async function AboutPage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { about } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <>
      <PageHead title={ui.about.pageTitle} lead={ui.about.pageLead}>
        <StartProject locale={locale} placement="about-head" />
      </PageHead>
      <section className={styles.about}>
        <div className={styles.story}>
          <h2>{ui.about.companyHeading}</h2>
          <CopyBlocks values={about.story} hint locale={locale} />
        </div>
        <div className={styles.founder}>
          <h2>
            <Copy value={about.founder.name} locale={locale} />
          </h2>
          <p>
            <Copy value={about.founder.role} locale={locale} />
          </p>
          <p>
            <Copy value={about.founder.bio} hint locale={locale} />
          </p>
        </div>
        <dl>
          {about.facts.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Copy value={value} locale={locale} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <Closing locale={locale} />
    </>
  );
}
