import { contentFor, findServiceFor, Locales, uiFor } from "@mso-site/core/content";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, DraftNote } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { ServiceTile, serviceColours } from "~/components/sections/service-tile";
import { Machine } from "~/components/toys/machine";
import { Quilt } from "~/components/toys/quilt";
import { requireLocale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import { servicePath } from "~/lib/routes";
import { pageMetadata } from "~/lib/site";
import styles from "./service.module.css";

interface Props {
  readonly params: Promise<{ lang: string; slug: string }>;
}

/** Any other slug is a 404, decided before the page runs. */
export const dynamicParams = false;
export const generateStaticParams = () => {
  const { services } = contentFor("en");
  return Locales.flatMap((lang) => services.map(({ slug }) => ({ lang, slug })));
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const locale = requireLocale(lang);
  const service = findServiceFor(locale, slug);
  if (service === undefined) return {};
  return pageMetadata({
    locale,
    path: `/services/${service.slug}`,
    title: service.name,
    description: service.summary,
  });
}

export default async function ServicePage({ params }: Props) {
  const { lang, slug } = await params;
  const locale = requireLocale(lang);
  const service = findServiceFor(locale, slug);
  if (service === undefined) notFound();
  const { projects, services } = contentFor(locale);
  const ui = uiFor(locale);
  const related = projects.find((project) => project.service === service.slug) ?? projects[0];
  return (
    <>
      <section
        className={`${styles.hero} ${serviceColours}`}
        data-service={service.slug}
        data-cta-zone
      >
        <div>
          <nav aria-label={ui.services.breadcrumbNav}>
            <Link href={localizedPath(locale, "/services")}>{ui.services.breadcrumb}</Link> /{" "}
            <span aria-current="page">{service.name}</span>
          </nav>
          <h1>{service.headline}</h1>
          <StartProject locale={locale} placement="service-hero" service={service.slug} />
        </div>
        <Machine service={service.slug} />
      </section>

      <section className={styles.intro}>
        <p>{service.intro}</p>
        <div>
          <h2>{ui.services.soundFamiliar}</h2>
          <ul>
            {service.fits.map((fit) => (
              <li key={fit}>{fit}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.includes}>
        <h2>{ui.services.inTheBox}</h2>
        <dl>
          {service.includes.map((item) => (
            <div key={item.title}>
              <dt>{item.title}</dt>
              <dd>{item.detail}</dd>
            </div>
          ))}
        </dl>
        <DraftNote of="services" locale={locale} />
      </section>

      {related !== undefined && (
        <section className={styles.related}>
          <Quilt service={related.service} across={8} down={4} />
          <div>
            <h2>
              <Copy value={related.name} locale={locale} />
            </h2>
            <p>
              <Copy value={related.client} locale={locale} />
            </p>
            {related.outcome !== undefined && (
              <p>
                <Copy value={related.outcome} hint locale={locale} />
              </p>
            )}
          </div>
        </section>
      )}

      <section className={styles.others}>
        <h2 className="sr-only">{ui.services.otherServices}</h2>
        {services
          .filter((other) => other.slug !== service.slug)
          .map((other) => (
            <ServiceTile key={other.slug} locale={locale} service={other} />
          ))}
      </section>
      <Closing locale={locale} service={service.slug} />
    </>
  );
}
