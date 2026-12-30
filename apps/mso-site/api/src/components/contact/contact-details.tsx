import { contentFor } from "@mso-site/core/content";
import { Copy } from "~/components/copy";
import type { Locale } from "~/lib/i18n";

/** Every way to reach the company that isn't the form. */
export function ContactDetails({ locale }: { locale: Locale }) {
  const { email, phone, location } = contentFor(locale).company;
  return (
    <ul>
      <li>
        {typeof email === "string" ? (
          <a href={`mailto:${email}`}>{email}</a>
        ) : (
          <Copy value={email} locale={locale} />
        )}
      </li>
      <li>
        {typeof phone === "string" ? (
          <a href={`tel:${phone.replaceAll(/[^+\d]/g, "")}`}>{phone}</a>
        ) : (
          <Copy value={phone} locale={locale} />
        )}
      </li>
      <li>
        <Copy value={location} locale={locale} />
      </li>
    </ul>
  );
}
