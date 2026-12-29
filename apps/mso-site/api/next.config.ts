import { assertProductionReady } from "@mso-site/core/deployment";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { responseHeaders } from "./src/lib/response-headers";

// Here rather than in `src/env.ts`, so no flag and no unused import can skip it.
assertProductionReady(process.env);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Workspace packages ship raw TypeScript; Next transpiles them.
  transpilePackages: ["@mso-site/core", "@repo/analytics", "@repo/db", "@repo/email"],
  // `ws` has optional native deps that must not be bundled; the Neon driver is kept
  // beside it so both resolve from node_modules.
  serverExternalPackages: ["@neondatabase/serverless", "ws"],
  headers: async () => [{ source: "/:path*", headers: responseHeaders(process.env) }],
};

export default withSentryConfig(nextConfig, {
  silent: !process.env.CI,
  telemetry: false,
  // The browser SDK reports errors only, and loads on demand. It traces nothing.
  suppressOnRouterTransitionStartWarning: true,
  // Source maps upload only where a token is set.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
