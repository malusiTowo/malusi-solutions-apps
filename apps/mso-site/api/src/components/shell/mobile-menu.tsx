"use client";

import { uiFor } from "@mso-site/core/content";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { Suspense, useRef } from "react";
import type { Locale } from "~/lib/i18n";
import { contactPath } from "~/lib/routes";
import { LanguageSwitcher } from "./language-switcher";
import { NavLinks } from "./nav-links";
import styles from "./shell.module.css";

/** A native disclosure, so it works before hydration and needs no focus trap. */
export function MobileMenu({ locale }: { locale: Locale }) {
  const ui = uiFor(locale);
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
        {ui.shell.menu}
      </summary>
      <div className={styles.menuPanel}>
        <nav aria-label={ui.shell.mainNav}>
          <NavLinks locale={locale} onNavigate={close} />
          <Link href={contactPath(locale)} onClick={close} data-cta="menu">
            {ui.cta.startProject}
          </Link>
        </nav>
        <Suspense fallback={null}>
          <LanguageSwitcher locale={locale} label={ui.languageSwitcher.label} onNavigate={close} />
        </Suspense>
      </div>
    </details>
  );
}
