"use client";

import { findService, type ServiceSlug } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { paths } from "~/prototype/directions";
import { LayerStack, layerOrder } from "./layer-stack";
import styles from "./stack.module.css";

const to = paths("stack");

/** The stack stays put while the services scroll past, and each one pulls out its layer. */
export function LayerTour() {
  const [active, setActive] = useState<ServiceSlug>("mobile-apps");
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const slug = findService(entry.target.getAttribute("data-layer") ?? undefined)?.slug;
          if (entry.isIntersecting && slug !== undefined) setActive(slug);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const item of list.current?.children ?? []) observer.observe(item);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.tour}>
      <div className={styles.tourStage}>
        <LayerStack active={active} dim />
      </div>
      <div ref={list}>
        {layerOrder.map((slug) => {
          const service = findService(slug);
          if (service === undefined) return null;
          return (
            <article key={slug} data-layer={slug} data-active={slug === active}>
              <LayerStack only={slug} className={styles.tourSingle} />
              <h3>{service.name}</h3>
              <p>{service.summary}</p>
              <ul>
                {service.fits.map((fit) => (
                  <li key={fit}>{fit}</li>
                ))}
              </ul>
              <Link href={to.service(slug)} className={styles.textLink}>
                More about {service.name} <ArrowRight aria-hidden size={18} />
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
