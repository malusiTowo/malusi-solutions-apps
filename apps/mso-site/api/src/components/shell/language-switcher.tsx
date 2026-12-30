"use client";

import {
  type Locale,
  Locales,
  localeHtmlLang,
  localeNativeNames,
  localeShortNames,
} from "@mso-site/core/content";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { switchLocalePath } from "~/lib/i18n";
import styles from "./shell.module.css";

/** Links to the same page in each language. Keeps the path and query string. */
export function LanguageSwitcher({
  locale,
  label,
  onNavigate,
  compact = false,
}: {
  locale: Locale;
  /** Accessible name, already localised (Language / Langue / …). */
  label: string;
  onNavigate?: () => void;
  /** Desktop header: short codes on screen, full native names for assistive tech. */
  compact?: boolean;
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
                hrefLang={localeHtmlLang[code]}
                lang={localeHtmlLang[code]}
                aria-current={current ? "true" : undefined}
                prefetch={false}
                onClick={onNavigate}
              >
                {compact ? (
                  <>
                    {localeShortNames[code]}
                    <span className="sr-only"> {localeNativeNames[code]}</span>
                  </>
                ) : (
                  localeNativeNames[code]
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
