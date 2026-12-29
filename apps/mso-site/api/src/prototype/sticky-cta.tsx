"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * The repeated call to action on small screens. It steps aside while a section
 * marked `data-cta-zone` is on screen, so it never doubles up on, or sits over,
 * the page's own buttons.
 */
export function StickyCta({ href, className }: { href: string; className: string | undefined }) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const zones = document.querySelectorAll("[data-cta-zone]");
    if (zones.length === 0) {
      setVisible(false);
      return;
    }
    const onScreen = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onScreen.add(entry.target);
          else onScreen.delete(entry.target);
        }
        setVisible(onScreen.size === 0);
      },
      // The sticky bars hide the top of the page, so a zone under them has gone.
      { rootMargin: "-140px 0px 0px" },
    );
    for (const zone of zones) observer.observe(zone);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <div
      className={className}
      data-visible={visible}
      inert={!visible}
      data-section="Sticky call to action"
    >
      <Link href={href}>Start a project</Link>
    </div>
  );
}
