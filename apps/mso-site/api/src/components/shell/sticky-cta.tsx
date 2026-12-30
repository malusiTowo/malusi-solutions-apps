"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Locale } from "~/lib/i18n";
import { contactPath } from "~/lib/routes";
import styles from "./shell.module.css";

/**
 * The repeated call to action on small screens. It steps aside while a section
 * marked `data-cta-zone` is on screen, so it never doubles up on, or sits over,
 * the page's own buttons. Pages without one, such as contact, never show it.
 */
export function StickyCta({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const zones = document.querySelectorAll("[data-cta-zone]");
    const onScreen = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onScreen.add(entry.target);
          else onScreen.delete(entry.target);
        }
        setVisible(onScreen.size === 0);
      },
      // The header covers the top of the page, so a zone under it has gone.
      { rootMargin: "-90px 0px 0px" },
    );
    for (const zone of zones) observer.observe(zone);
    return () => {
      observer.disconnect();
      setVisible(false);
    };
  }, [pathname]);

  return (
    <div className={styles.sticky} data-visible={visible} inert={!visible}>
      <Link href={contactPath(locale)} data-cta="sticky">
        {label}
      </Link>
    </div>
  );
}
