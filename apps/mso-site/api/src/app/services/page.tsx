import { services } from "@mso-site/core/content";
import { DraftNote } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { ServiceTile } from "~/components/sections/service-tile";
import { pageMetadata } from "~/lib/site";
import styles from "./services.module.css";

export const metadata = pageMetadata({
  path: "/services",
  title: "Services",
  description:
    "Mobile apps, web apps, AI automation and bespoke systems: what each one is for, and when it fits.",
});

export default function ServicesPage() {
  return (
    <>
      <PageHead
        tone="yellow"
        title="Four kinds of thing we make."
        lead="Pick the one that sounds like your problem. If it’s a bit of two, say so and we’ll sort it out together."
      >
        <StartProject placement="services-head" />
        <DraftNote of="services" />
      </PageHead>
      {services.map((service) => (
        <section key={service.slug} className={styles.service}>
          <h2 className="sr-only">{service.name}</h2>
          <ServiceTile service={service} />
          <div className={styles.fits}>
            <h3>A good fit when</h3>
            <ul>
              {service.fits.map((fit) => (
                <li key={fit}>{fit}</li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      <Closing />
    </>
  );
}
