"use client";

import { findService, type ServiceSlug } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { paths } from "~/prototype/directions";
import { LayerStack, layerOrder } from "./layer-stack";
import styles from "./stack.module.css";

const to = paths("stack");

export function StackHero() {
  const [active, setActive] = useState<ServiceSlug | undefined>();
  const service = findService(active);
  return (
    <section className={styles.hero} data-cta-zone data-section="Hero">
      <div className={styles.heroCopy}>
        <h1>Every layer of your software, built as one.</h1>
        <p className={styles.lead}>
          Mobile apps, web apps, AI automation and the bespoke systems underneath. Start with the
          layer you need.
        </p>
        <div className={styles.actions}>
          <Link href={to.contact(active)} className={styles.button}>
            Start a project <ArrowRight aria-hidden size={20} />
          </Link>
          <Link href={to.section("work")} className={styles.textLink}>
            See selected work
          </Link>
        </div>
      </div>
      <LayerStack active={active} dim className={styles.heroStack} />
      <div className={styles.layers} data-section="Hero: layer picker">
        <div role="group" aria-label="Pick out a layer">
          {layerOrder.map((slug) => (
            <button
              key={slug}
              type="button"
              data-layer={slug}
              aria-pressed={slug === active}
              onClick={() => setActive(slug === active ? undefined : slug)}
            >
              {findService(slug)?.name}
            </button>
          ))}
        </div>
        <p aria-live="polite">
          {service?.summary ?? "Choose a layer to pull it out of the stack."}
        </p>
      </div>
    </section>
  );
}
