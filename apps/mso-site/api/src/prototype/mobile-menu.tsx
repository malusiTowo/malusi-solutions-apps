"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { type DirectionSlug, navItems, paths } from "./directions";

/** A native disclosure, so it works before hydration and needs no focus trap. */
export function MobileMenu({
  direction,
  className,
}: {
  direction: DirectionSlug;
  className: string | undefined;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (details.current) details.current.open = false;
  };
  const to = paths(direction);
  return (
    <details
      ref={details}
      className={className}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        close();
        details.current?.querySelector("summary")?.focus();
      }}
    >
      <summary>
        <Menu aria-hidden size={20} data-icon="open" />
        <X aria-hidden size={20} data-icon="close" />
        Menu
      </summary>
      <nav aria-label="Main">
        {navItems.map((item) => (
          <Link key={item.id} href={to.section(item.id)} onClick={close}>
            {item.label}
          </Link>
        ))}
        <Link href={to.contact()} onClick={close}>
          Contact
        </Link>
      </nav>
    </details>
  );
}
