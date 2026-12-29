"use client";

import { uiFor } from "@mso-site/core/content";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "~/lib/i18n";
import { stripLocalePrefix } from "~/lib/i18n";
import { navItemsFor } from "~/lib/routes";

/** The main links, with the page being read marked as current. */
export function NavLinks({
  locale,
  onNavigate,
}: {
  locale: Locale;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() || "/";
  const bare = stripLocalePrefix(pathname);
  const ui = uiFor(locale);
  return navItemsFor(locale, ui.nav).map(({ href, label }) => {
    const itemBare = stripLocalePrefix(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={
          bare === itemBare ? "page" : bare.startsWith(`${itemBare}/`) ? "true" : undefined
        }
        onClick={onNavigate}
      >
        {label}
      </Link>
    );
  });
}
