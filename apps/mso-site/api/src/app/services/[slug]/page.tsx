import { findService, projects, services } from "@mso-site/core/content";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, DraftNote } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { ServiceTile, serviceColours } from "~/components/sections/service-tile";
import { Machine } from "~/components/toys/machine";
import { Quilt } from "~/components/toys/quilt";
import { servicePath } from "~/lib/routes";
import { pageMetadata } from "~/lib/site";
import styles from "./service.module.css";

interface Props {
  readonly params: Promise<{ slug: string }>;
}

/** Any other slug is a 404, decided before the page runs. */
export const dynamicParams = false;
export const generateStaticParams = () => services.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = findService((await params).slug);
  if (service === undefined) return {};
  return pageMetadata({
    path: servicePath(service.slug),
    title: service.name,
    description: service.summary,
  });
}

export default async function ServicePage({ params }: Props) {
  const service = findService((await params).slug);
  if (service === undefined) notFound();
  const related = projects.find((project) => project.service === service.slug) ?? projects[0];
  return (
    <>
      <section
        className={`${styles.hero} ${serviceColours}`}
        data-service={service.slug}
        data-cta-zone
      >
        <div>
          <nav aria-label="Breadcrumb">
            <Link href="/services">Services</Link> / <span aria-current="page">{service.name}</span>
          </nav>
          <h1>{service.headline}</h1>
          <StartProject placement="service-hero" service={service.slug} />
        </div>
        <Machine service={service.slug} />
      </section>

      <section className={styles.intro}>
        <p>{service.intro}</p>
        <div>
          <h2>Sound familiar?</h2>
          <ul>
            {service.fits.map((fit) => (
              <li key={fit}>{fit}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.includes}>
        <h2>In the box</h2>
        <dl>
          {service.includes.map((item) => (
            <div key={item.title}>
              <dt>{item.title}</dt>
              <dd>{item.detail}</dd>
            </div>
          ))}
        </dl>
        <DraftNote of="services" />
      </section>

      {related !== undefined && (
        <section className={styles.related}>
          <Quilt service={related.service} across={8} down={4} />
          <div>
            <h2>
              <Copy value={related.name} />
            </h2>
            <p>
              <Copy value={related.client} />
            </p>
            <p>
              <Copy value={related.outcome} hint />
            </p>
          </div>
        </section>
      )}

      <section className={styles.others}>
        <h2 className="sr-only">Other services</h2>
        {services
          .filter((other) => other.slug !== service.slug)
          .map((other) => (
            <ServiceTile key={other.slug} service={other} />
          ))}
      </section>
      <Closing service={service.slug} />
    </>
  );
}
