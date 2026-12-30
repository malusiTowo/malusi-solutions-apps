import { contentFor, uiFor } from "@mso-site/core/content";
import { DraftNote } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { ServiceTile } from "~/components/sections/service-tile";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";
import styles from "./services.module.css";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/services",
    title: ui.metadata.servicesTitle,
    description: ui.metadata.servicesDescription,
  });
}

export default async function ServicesPage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { services } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <>
      <PageHead tone="yellow" title={ui.services.pageTitle} lead={ui.services.pageLead}>
        <StartProject locale={locale} placement="services-head" />
        <DraftNote of="services" locale={locale} />
      </PageHead>
      {services.map((service) => (
        <section key={service.slug} className={styles.service}>
          <h2 className="sr-only">{service.name}</h2>
          <ServiceTile locale={locale} service={service} />
          <div className={styles.fits}>
            <h3>{ui.services.goodFitWhen}</h3>
            <ul>
              {service.fits.map((fit) => (
                <li key={fit}>{fit}</li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      <Closing locale={locale} />
    </>
  );
}
