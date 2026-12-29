import { createEnv } from "@t3-oss/env-nextjs";

type Text = string | undefined;

/**
 * Any text, or nothing. Written by hand instead of with Effect Schema because browser
 * code imports this file, and Effect would then be downloaded on every page.
 */
const text = {
  "~standard": {
    version: 1 as const,
    vendor: "mso-site",
    validate: (value: unknown) =>
      value === undefined || typeof value === "string"
        ? { value }
        : { issues: [{ message: "Expected text" }] },
    types: undefined as { readonly input: Text; readonly output: Text } | undefined,
  },
};

/**
 * Typed environment. Import from `~/env` instead of `process.env`.
 *
 * Every variable is optional here because what is required depends on the
 * deployment: nothing on a preview, the full set in production. `@mso-site/core`
 * decides that and checks the values (`deployment.ts`), and `next.config.ts` stops a
 * production build that falls short.
 */
export const env = createEnv({
  server: {
    /** Set by Vercel: `production`, `preview` or `development`. */
    VERCEL_ENV: text,
    VERCEL_URL: text,
    /** "1" turns on preview mode. Ignored in production. */
    SITE_PREVIEW_MODE: text,
    /** "1" lets a Vercel preview use the live services it has keys for. */
    SITE_PREVIEW_LIVE_SERVICES: text,
    /** "0" switches the form off and shows contact details instead. */
    CONTACT_FORM_ENABLED: text,
    DATABASE_URL: text,
    RESEND_API_KEY: text,
    CONTACT_RECIPIENT_EMAIL: text,
    CONTACT_FROM_EMAIL: text,
    CONTACT_SEND_CONFIRMATION: text,
    CONTACT_HASH_SECRET: text,
    CRON_SECRET: text,
    TURNSTILE_SECRET_KEY: text,
    SENTRY_DSN: text,
  },
  client: {
    NEXT_PUBLIC_SITE_URL: text,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: text,
    NEXT_PUBLIC_POSTHOG_KEY: text,
    NEXT_PUBLIC_POSTHOG_HOST: text,
    NEXT_PUBLIC_SENTRY_DSN: text,
  },
  shared: { NODE_ENV: text },
  experimental__runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  },
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
