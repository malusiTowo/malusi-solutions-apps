import type { ServiceSlug } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { contactPath } from "~/lib/routes";
import styles from "./cta-link.module.css";

/** The site's one main action. `placement` says where it was clicked, for analytics. */
export function StartProject({ placement, service }: { placement: string; service?: ServiceSlug }) {
  return (
    <Link href={contactPath(service)} className={styles.button} data-cta={placement}>
      Start a project <ArrowRight aria-hidden size={22} strokeWidth={2.5} />
    </Link>
  );
}

/** The main action beside a quieter way to keep reading. */
export function Actions({
  placement,
  secondary,
}: {
  placement: string;
  secondary: { readonly href: string; readonly label: string };
}) {
  return (
    <div className={styles.row}>
      <StartProject placement={placement} />
      <Link href={secondary.href} className={styles.quiet}>
        {secondary.label}
      </Link>
    </div>
  );
}
