"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { contactPath } from "~/lib/routes";
import { NavLinks } from "./nav-links";
import styles from "./shell.module.css";

/** A native disclosure, so it works before hydration and needs no focus trap. */
export function MobileMenu() {
  const details = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (details.current !== null) details.current.open = false;
  };
  return (
    <details
      ref={details}
      className={styles.menu}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        close();
        details.current?.querySelector("summary")?.focus();
      }}
      onBlur={(event) => {
        // Closes when the keyboard moves on past the last link.
        const next = event.relatedTarget;
        if (next !== null && !event.currentTarget.contains(next)) close();
      }}
    >
      <summary>
        <Menu aria-hidden size={20} data-icon="open" />
        <X aria-hidden size={20} data-icon="close" />
        Menu
      </summary>
      <nav aria-label="Main">
        <NavLinks onNavigate={close} />
        <Link href={contactPath()} onClick={close} data-cta="menu">
          Start a project
        </Link>
      </nav>
    </details>
  );
}
