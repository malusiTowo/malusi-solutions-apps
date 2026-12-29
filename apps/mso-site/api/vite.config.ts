import { defaultExclude, defineConfig } from "vite-plus";

export default defineConfig({
  // Lets Vitest resolve the app's `~/*` alias (tsconfig paths), as Next does.
  resolve: { tsconfigPaths: true },
  test: {
    // Playwright owns these.
    exclude: [...defaultExclude, "e2e/**"],
  },
  run: {
    tasks: {
      build: {
        command: "next build",
        dependsOn: [{ task: "build", from: "dependencies" }],
        // Cached tasks run with a filtered environment: only the vars below
        // (fingerprinted) plus vp's common set (CI, NEXT_*, PATH, …) reach the
        // task. Add a new env var here or the cache will span changes to it —
        // and `next build` won't see it at all.
        env: [
          "NODE_ENV",
          "SKIP_ENV_VALIDATION",
          "VERCEL",
          "VERCEL_ENV",
          "VERCEL_URL",
          "VERCEL_GIT_COMMIT_SHA",
          "SITE_PREVIEW_MODE",
          "SITE_PREVIEW_LIVE_SERVICES",
          "CONTACT_FORM_ENABLED",
          "DATABASE_URL",
          "RESEND_API_KEY",
          "CONTACT_RECIPIENT_EMAIL",
          "CONTACT_FROM_EMAIL",
          "CONTACT_SEND_CONFIRMATION",
          "CONTACT_HASH_SECRET",
          "CRON_SECRET",
          "TURNSTILE_SECRET_KEY",
          "NEXT_PUBLIC_SITE_URL",
          "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
          "NEXT_PUBLIC_POSTHOG_KEY",
          "NEXT_PUBLIC_POSTHOG_HOST",
          "SENTRY_DSN",
          "NEXT_PUBLIC_SENTRY_DSN",
          "SENTRY_AUTH_TOKEN",
          "SENTRY_ORG",
          "SENTRY_PROJECT",
        ],
        // Don't archive Next's incremental build cache.
        output: [".next/**", "!.next/cache/**"],
      },
      typecheck: {
        command: "tsc --noEmit",
      },
    },
  },
});
