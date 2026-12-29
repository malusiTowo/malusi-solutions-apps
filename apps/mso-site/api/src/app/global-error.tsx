"use client";

import { useEffect } from "react";
import { reportBrowserError } from "~/lib/browser-reporting";

/** Stands in for the whole document when the layout itself fails, so it needs no styles. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    void reportBrowserError(error);
  }, [error]);
  return (
    <html lang="en">
      <body
        style={{ padding: 32, background: "#d9c8ff", color: "#28104f", fontFamily: "sans-serif" }}
      >
        <title>Something went wrong</title>
        <h1>Something came loose.</h1>
        <p>The site didn’t load properly. Trying again often fixes it.</p>
        <button type="button" onClick={reset}>
          Try again
        </button>
      </body>
    </html>
  );
}
