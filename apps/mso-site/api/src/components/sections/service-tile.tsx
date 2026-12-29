import type { Service } from "@mso-site/core/content";
import Link from "next/link";
import { Machine } from "~/components/toys/machine";
import { servicePath } from "~/lib/routes";
import styles from "./service-tile.module.css";

/** Sets `--tile` and `--on-tile` for the service named in `data-service`. */
export const serviceColours = styles.colours;

export function ServiceTile({ service }: { service: Service }) {
  return (
    <Link
      href={servicePath(service.slug)}
      className={`${styles.tile} ${styles.colours}`}
      data-service={service.slug}
    >
      <span>
        <strong>{service.name}</strong>
        <span>{service.summary}</span>
      </span>
      <Machine service={service.slug} />
    </Link>
  );
}
