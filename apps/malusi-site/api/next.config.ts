import { join } from "node:path";
import { buildSite, imagesOf } from "@malusi-site/core/content";
import { siteContentSource } from "@malusi-site/core/content/data";
import { resolveSiteUrl } from "@malusi-site/core/deployment";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { assertPictureFiles } from "./src/lib/picture-files";
import { responseHeaders } from "./src/lib/response-headers";

// Every build starts here, whichever command runs it, so invalid content or a production
// build without a real address stops before anything is compiled.
const site = buildSite(siteContentSource);
assertPictureFiles(imagesOf(site), join(import.meta.dirname, "public"));
resolveSiteUrl(process.env, site.settings.siteUrl);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Workspace packages ship raw TypeScript; Next transpiles them.
  transpilePackages: ["@malusi-site/core", "@repo/analytics"],
  // Browser code has to know which deployment it is on. Always written, so an analytics
  // key can never reach a preview without it.
  env: { NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV ?? "" },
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
