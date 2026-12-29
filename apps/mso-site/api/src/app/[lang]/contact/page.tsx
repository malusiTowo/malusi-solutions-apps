import { contentFor, findServiceFor, uiFor } from "@mso-site/core/content";
import { ContactDetails } from "~/components/contact/contact-details";
import { ContactForm } from "~/components/contact/contact-form";
import { Copy } from "~/components/copy";
import { ToyPit } from "~/components/toys/toy-pit";
import { env } from "~/env";
import { contactMode } from "~/lib/contact";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";
import styles from "./contact.module.css";

interface Props {
  readonly params: Promise<{ lang: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/contact",
    title: ui.metadata.contactTitle,
    description: ui.metadata.contactDescription,
  });
}

export default async function ContactPage({ params, searchParams }: Props) {
  const locale = requireLocale((await params).lang);
  const { service } = await searchParams;
  const chosen =
    typeof service === "string" ? findServiceFor(locale, service)?.slug : undefined;
  const formOpen = contactMode.kind === "live" || contactMode.kind === "preview";
  const ui = uiFor(locale);
  const { company } = contentFor(locale);
  return (
    <section className={styles.contact}>
      <div className={styles.side}>
        <div className={styles.pitch}>
          <h1>{ui.contact.pageTitle}</h1>
          <p>{ui.contact.pageLead}</p>
        </div>
        <ToyPit className={styles.pit} />
        <div className={styles.direct}>
          <h2>{ui.contact.directHeading}</h2>
          <ContactDetails locale={locale} />
          <p>
            {ui.contact.replyWithin} <Copy value={company.responseTime} locale={locale} />
          </p>
        </div>
      </div>
      {formOpen ? (
        <ContactForm
          key={`${locale}-${chosen}`}
          locale={locale}
          service={chosen ?? ""}
          turnstileSiteKey={
            contactMode.kind === "live" ? env.NEXT_PUBLIC_TURNSTILE_SITE_KEY : undefined
          }
          details={<ContactDetails locale={locale} />}
        />
      ) : (
        <div className={styles.closed}>
          <h2>{ui.contact.formClosedHeading}</h2>
          <p>{ui.contact.formClosedLead}</p>
          <ContactDetails locale={locale} />
        </div>
      )}
    </section>
  );
}
