"use client";

import { parseLocale, uiFor } from "@mso-site/core/content";
import { useParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import button from "~/components/cta-link.module.css";
import { PageHead } from "~/components/sections/page-head";
import { readBrowserLocale } from "~/lib/browser-locale";
import { reportBrowserError } from "~/lib/browser-reporting";

export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  const params = useParams();
  const locale = useMemo(() => parseLocale(params?.lang) ?? readBrowserLocale(), [params?.lang]);
  const ui = uiFor(locale);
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
