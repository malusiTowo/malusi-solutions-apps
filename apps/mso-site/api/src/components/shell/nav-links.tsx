"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItems } from "~/lib/routes";

/** The main links, with the page being read marked as current. */
export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return navItems.map(({ href, label }) => (
    <Link
      key={href}
      href={href}
      aria-current={
        pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "true" : undefined
      }
      onClick={onNavigate}
    >
      {label}
    </Link>
  ));
}
