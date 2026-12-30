"use client";

import { useEffect } from "react";
import { reportBrowserError } from "~/lib/browser-reporting";
import styles from "./error.module.css";

/** What a visitor sees when a page fails. The details go to error reporting, not here. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    void reportBrowserError(error);
  }, [error]);
  return (
    <main id="main" tabIndex={-1} className={styles.error}>
      <h1>The needle skipped.</h1>
      <p>This page didn’t load properly. Trying again often fixes it.</p>
      <button type="button" className="pill" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
