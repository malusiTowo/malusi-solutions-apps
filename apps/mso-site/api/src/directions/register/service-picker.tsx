"use client";

import { type ServiceSlug, services } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { paths } from "~/prototype/directions";
import styles from "./register.module.css";

/** The hero's call to action: the choice made here arrives filled in on the form. */
export function ServicePicker() {
  const [chosen, setChosen] = useState<ServiceSlug | undefined>();
  return (
    <div className={styles.picker} data-section="Hero: service picker">
      <fieldset>
        <legend>What do you need?</legend>
        {services.map((service) => (
          <label key={service.slug}>
            <input
              type="radio"
              name="service"
              value={service.slug}
              checked={chosen === service.slug}
              onChange={() => setChosen(service.slug)}
            />
            <span>{service.name}</span>
          </label>
        ))}
      </fieldset>
      <Link href={paths("register").contact(chosen)} className={styles.button}>
        Start a project <ArrowRight aria-hidden size={18} />
      </Link>
    </div>
  );
}
