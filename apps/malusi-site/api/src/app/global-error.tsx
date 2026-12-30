"use client";

import { useEffect } from "react";
import { reportBrowserError } from "~/lib/browser-reporting";
import { palette } from "~/theme/crate";

/** Stands in for the whole document when the layout itself fails, so it needs no styles. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    void reportBrowserError(error);
  }, [error]);
  return (
    <html lang="en">
      <body
        style={{
          padding: 32,
          background: palette.ground,
          color: palette.ink,
          fontFamily: "sans-serif",
        }}
      >
        <title>Something went wrong</title>
        <h1>The needle skipped.</h1>
        <p>The site didn’t load properly. Trying again often fixes it.</p>
        <button
          type="button"
          onClick={reset}
          style={{
            marginTop: 16,
            padding: "12px 24px",
            border: 0,
            borderRadius: 999,
            background: palette.orange,
            color: palette.ground,
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
