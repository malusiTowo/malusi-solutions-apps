"use client";

import { uiFor } from "@mso-site/core/content";
import { useEffect } from "react";
import button from "~/components/cta-link.module.css";
import { PageHead } from "~/components/sections/page-head";
import { reportBrowserError } from "~/lib/browser-reporting";
import { DEFAULT_LOCALE } from "~/lib/i18n";

export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  const ui = uiFor(DEFAULT_LOCALE);
  useEffect(() => {
    void reportBrowserError(error);
  }, [error]);
  return (
    <PageHead tone="pink" title={ui.error.heading} lead={ui.error.lead}>
      <button type="button" className={button.button} onClick={reset}>
        {ui.error.tryAgain}
      </button>
    </PageHead>
  );
}
