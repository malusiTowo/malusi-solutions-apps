"use client";

import { uiFor } from "@mso-site/core/content";
import { useEffect, useMemo } from "react";
import { readBrowserLocale } from "~/lib/browser-locale";
import { reportBrowserError } from "~/lib/browser-reporting";
import { localeHtmlLang } from "~/lib/i18n";

/** Stands in for the whole document when the layout itself fails, so it needs no styles. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  const locale = useMemo(() => readBrowserLocale(), []);
  const ui = uiFor(locale);
  useEffect(() => {
    void reportBrowserError(error);
  }, [error]);
  return (
    <html lang={localeHtmlLang[locale]}>
      <body
        style={{ padding: 32, background: "#d9c8ff", color: "#28104f", fontFamily: "sans-serif" }}
      >
        <title>{ui.error.globalTitle}</title>
        <h1>{ui.error.heading}</h1>
        <p>{ui.error.globalLead}</p>
        <button type="button" onClick={reset}>
          {ui.error.tryAgain}
        </button>
      </body>
    </html>
  );
}
