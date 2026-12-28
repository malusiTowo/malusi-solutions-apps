import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/**
 * Validated environment for @idea-discovery/api.
 *
 * Values come from `apps/idea-discovery/api/.env`, written by `pnpm factory sync idea-discovery`
 * from Infisical. Everything is `.optional()` on purpose: the app must boot before any
 * service is provisioned, and each feature degrades on its own (no Anthropic key → the
 * heuristic extractor; no Clerk keys → access is locked unless dev-local mode is on).
 *
 * Import from `~/env` rather than reading `process.env` directly.
 */
export const env = createEnv({
  shared: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },
  server: {
    /** Neon pooled connection string — used by both drivers at runtime. */
    DATABASE_URL: z.string().url().optional(),
    /** Neon direct endpoint. drizzle-kit DDL only; the app never reads it. */
    DATABASE_URL_UNPOOLED: z.string().url().optional(),
    /** Optional comma-separated read replicas. */
    DATABASE_REPLICA_URLS: z.string().optional(),

    CLERK_SECRET_KEY: z.string().optional(),
    /** Comma-separated Clerk user ids allowed into this internal tool. Empty denies everyone. */
    IDEA_DISCOVERY_ALLOWED_USER_IDS: z.string().optional(),
    /**
     * "1" opens the dashboard without Clerk as a single local owner. Ignored whenever
     * NODE_ENV is "production", so it can never apply to a production build.
     */
    IDEA_DISCOVERY_DEV_LOCAL_MODE: z.string().optional(),

    ANTHROPIC_API_KEY: z.string().optional(),

    SENTRY_DSN: z.string().url().optional(),
    SENTRY_AUTH_TOKEN: z.string().optional(),
    SENTRY_ORG: z.string().optional(),
    SENTRY_PROJECT: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
    NEXT_PUBLIC_POSTHOG_HOST: z.string().url().optional(),
    NEXT_PUBLIC_SENTRY_DSN: z.string().url().optional(),
    NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  },
  experimental__runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  },
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
