import { company } from "@mso-site/core/content";
import { Copy } from "~/components/copy";

/** Every way to reach the company that isn't the form. */
export function ContactDetails() {
  const { email, phone, location } = company;
  return (
    <ul>
      <li>
        {typeof email === "string" ? (
          <a href={`mailto:${email}`}>{email}</a>
        ) : (
          <Copy value={email} />
        )}
      </li>
      <li>
        {typeof phone === "string" ? (
          <a href={`tel:${phone.replaceAll(/[^+\d]/g, "")}`}>{phone}</a>
        ) : (
          <Copy value={phone} />
        )}
      </li>
      <li>
        <Copy value={location} />
      </li>
    </ul>
  );
}
