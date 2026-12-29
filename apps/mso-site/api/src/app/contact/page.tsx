import { company, findService } from "@mso-site/core/content";
import { ContactDetails } from "~/components/contact/contact-details";
import { ContactForm } from "~/components/contact/contact-form";
import { Copy } from "~/components/copy";
import { ToyPit } from "~/components/toys/toy-pit";
import { env } from "~/env";
import { contactMode } from "~/lib/contact";
import { pageMetadata } from "~/lib/site";
import styles from "./contact.module.css";

export const metadata = pageMetadata({
  path: "/contact",
  title: "Start a project",
  description: "Tell Malusi Solutions what you need. Half an idea is a fine place to start.",
});

interface Props {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ContactPage({ searchParams }: Props) {
  const { service } = await searchParams;
  const chosen = typeof service === "string" ? findService(service)?.slug : undefined;
  const formOpen = contactMode.kind === "live" || contactMode.kind === "preview";
  return (
    <section className={styles.contact}>
      <div className={styles.side}>
        <div className={styles.pitch}>
          <h1>What are we building?</h1>
          <p>Half an idea is a fine place to start.</p>
        </div>
        <ToyPit className={styles.pit} />
        <div className={styles.direct}>
          <h2>Rather talk directly?</h2>
          <ContactDetails />
          <p>
            We reply within: <Copy value={company.responseTime} />
          </p>
        </div>
      </div>
      {formOpen ? (
        <ContactForm
          key={chosen}
          service={chosen ?? ""}
          turnstileSiteKey={
            contactMode.kind === "live" ? env.NEXT_PUBLIC_TURNSTILE_SITE_KEY : undefined
          }
          details={<ContactDetails />}
        />
      ) : (
        <div className={styles.closed}>
          <h2>The form is closed for now.</h2>
          <p>Please get in touch directly instead:</p>
          <ContactDetails />
        </div>
      )}
    </section>
  );
}
