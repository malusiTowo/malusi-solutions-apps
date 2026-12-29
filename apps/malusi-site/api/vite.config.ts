import { defaultExclude, defineConfig } from "vite-plus";

export default defineConfig({
  // Lets Vitest resolve the app's `~/*` alias (tsconfig paths), as Next does.
  resolve: { tsconfigPaths: true },
  // Next compiles JSX itself, so tsconfig leaves it alone. Vitest needs it compiled.
  oxc: { jsx: { runtime: "automatic" } },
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
          "VERCEL_ENV",
          "NEXT_PUBLIC_SITE_URL",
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
