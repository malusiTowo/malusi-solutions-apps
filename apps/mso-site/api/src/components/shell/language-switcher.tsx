"use client";

import { type Locale, Locales, localeNativeNames } from "@mso-site/core/content";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { switchLocalePath } from "~/lib/i18n";
import styles from "./shell.module.css";

/** Links to the same page in each language. Keeps the path and query string. */
export function LanguageSwitcher({
  locale,
  label,
  onNavigate,
}: {
  locale: Locale;
  /** Accessible name, already localised (Language / Langue / …). */
  label: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() || "/";
  const search = useSearchParams();
  const query = search?.toString();
  const suffix = query ? `?${query}` : "";

  return (
    <nav aria-label={label} className={styles.langs}>
      <ul>
        {Locales.map((code) => {
          const current = code === locale;
          const href = switchLocalePath(code, pathname, suffix) || "/";
          return (
            <li key={code}>
              <Link
                href={href}
                hrefLang={code === "zh" ? "zh-Hans" : code}
                lang={code === "zh" ? "zh-Hans" : code}
                aria-current={current ? "true" : undefined}
                prefetch={false}
                onClick={onNavigate}
              >
                {localeNativeNames[code]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
