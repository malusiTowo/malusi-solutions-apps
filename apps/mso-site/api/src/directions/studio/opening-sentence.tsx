"use client";

import { findService, type ServiceSlug, services } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { paths } from "~/prototype/directions";
import styles from "./studio.module.css";

/** A sentence to finish. The answer arrives filled in on the contact form. */
export function OpeningSentence() {
  const [service, setService] = useState<ServiceSlug | undefined>();
  return (
    <div className={styles.sentence} data-section="Hero: opening sentence">
      <p>
        <label htmlFor="studio-need">I'm looking for </label>
        <select
          id="studio-need"
          value={service ?? ""}
          onChange={(event) => setService(findService(event.target.value)?.slug)}
        >
          <option value="">some advice first</option>
          {services.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.noun}
            </option>
          ))}
        </select>
      </p>
      <Link href={paths("studio").contact(service)} className={styles.button}>
        Start a project <ArrowRight aria-hidden size={20} />
      </Link>
    </div>
  );
}
