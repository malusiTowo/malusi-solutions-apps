"use client";

import { findService, services } from "@mso-site/core/content";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { type DirectionSlug, directions, findDirection, paths } from "./directions";
import styles from "./prototype-bar.module.css";

// The bundler replaces NODE_ENV with a literal, which is what keeps the overlay
// out of production bundles; `~/env` would be read at runtime and leave it in.
const FeedbackTools =
  process.env.NODE_ENV === "production"
    ? null
    : dynamic(() => import("./feedback/feedback-tools"), { ssr: false });

const pageName = (path: string) => {
  if (path === "/contact") return "Contact";
  const service = findService(path.match(/^\/services\/([^/]+)$/)?.[1]);
  return service ? `Service: ${service.name}` : "Home";
};

/**
 * Prototype controls. The bar is in the page flow and sticks to the top, and it
 * publishes its height as `--bar-h` so each direction's header sits below it.
 */
export function PrototypeBar({ direction }: { direction: DirectionSlug }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const bar = useRef<HTMLDivElement>(null);
  const page = pathname.slice(paths(direction).home.length);
  const suffix = `${page}${search === "" ? "" : `?${search}`}`;

  useEffect(() => {
    const element = bar.current;
    if (element === null) return;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty("--bar-h", `${element.offsetHeight}px`);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={bar}
      className={styles.bar}
      data-prototype-bar
      role="region"
      aria-label="Prototype controls"
    >
      <Link href="/prototype" className={styles.title}>
        Prototype
      </Link>
      <nav aria-label="Visual direction" className={styles.directions}>
        {directions.map((item, index) => (
          <Link
            key={item.slug}
            href={`/prototype/${item.slug}${suffix}`}
            aria-current={item.slug === direction ? "true" : undefined}
            aria-label={`Direction ${index + 1}: ${item.name}`}
          >
            <span>{index + 1}</span>
            <span className={styles.wide}>{item.name}</span>
          </Link>
        ))}
      </nav>
      <label className={styles.page}>
        <span className="sr-only">Page</span>
        <select
          value={page}
          onChange={(event) => router.push(`/prototype/${direction}${event.target.value}`)}
        >
          <option value="">Home</option>
          {services.map((service) => (
            <option key={service.slug} value={`/services/${service.slug}`}>
              {service.name}
            </option>
          ))}
          <option value="/contact">Contact</option>
        </select>
      </label>
      <span className={styles.spacer} />
      {FeedbackTools !== null && (
        <FeedbackTools
          direction={findDirection(direction)?.name ?? direction}
          page={pageName(page)}
          path={pathname}
        />
      )}
    </div>
  );
}
