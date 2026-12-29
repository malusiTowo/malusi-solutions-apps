import { createEnv } from "@t3-oss/env-nextjs";

type Text = string | undefined;

/**
 * An optional value, written by hand rather than with Zod or Effect Schema because
 * browser code imports this file and every page would then download the library.
 */
const optional = (isValid: (value: string) => boolean, expected: string) => ({
  "~standard": {
    version: 1 as const,
    vendor: "malusi-site",
    validate: (value: unknown) =>
      value === undefined || (typeof value === "string" && isValid(value))
        ? { value }
        : { issues: [{ message: `Expected ${expected}` }] },
    types: undefined as { readonly input: Text; readonly output: Text } | undefined,
  },
});

const text = optional(() => true, "text");
const httpsUrl = optional(
  (value) => URL.canParse(value) && new URL(value).protocol === "https:",
  "an https: URL",
);

/** Validated, typed environment. Import from `~/env` instead of `process.env`. */
export const env = createEnv({
  server: {
    /** Set by Vercel: `production`, `preview` or `development`. */
    VERCEL_ENV: text,
    SENTRY_DSN: httpsUrl,
  },
  client: {
    /** Checked by `resolveSiteUrl`, which also knows what production requires. */
    NEXT_PUBLIC_SITE_URL: text,
    /** Copied from `VERCEL_ENV` by `next.config.ts`. */
    NEXT_PUBLIC_VERCEL_ENV: text,
    NEXT_PUBLIC_POSTHOG_KEY: text,
    NEXT_PUBLIC_POSTHOG_HOST: httpsUrl,
    NEXT_PUBLIC_SENTRY_DSN: httpsUrl,
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  },
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
