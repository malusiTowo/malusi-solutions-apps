"use client";

import { useEffect } from "react";
import button from "~/components/cta-link.module.css";
import { PageHead } from "~/components/sections/page-head";
import { reportBrowserError } from "~/lib/browser-reporting";

export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    void reportBrowserError(error);
  }, [error]);
  return (
    <PageHead
      tone="pink"
      title="Something came loose."
      lead="This page didn’t load properly. Trying again often fixes it."
    >
      <button type="button" className={button.button} onClick={reset}>
        Try again
      </button>
    </PageHead>
  );
}
