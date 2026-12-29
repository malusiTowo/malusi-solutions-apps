import { Either, Schema } from "effect";
import { SiteUrl } from "./content/schema";

/**
 * What this deployment may do, decided from its environment variables. Only an explicit
 * `VERCEL_ENV=production` is the public site; anything else, including no value at all,
 * stays out of search indexes and collects no analytics.
 */
export type DeploymentEnv = Readonly<Record<string, string | undefined>>;

export const isProduction = (env: DeploymentEnv): boolean => env.VERCEL_ENV === "production";

/**
 * The site's address: `NEXT_PUBLIC_SITE_URL`, or else the one in the content settings.
 * Throws on a malformed address, and on a production build that has none yet, because
 * every canonical link and share image would point nowhere.
 */
export const resolveSiteUrl = (env: DeploymentEnv, contentUrl: string): URL => {
  const value = env.NEXT_PUBLIC_SITE_URL?.trim() || contentUrl;
  const url = new URL(
    Schema.decodeUnknownEither(SiteUrl)(value).pipe(
      Either.getOrThrowWith(
        () => new Error(`NEXT_PUBLIC_SITE_URL must look like https://example.com, without a path.`),
      ),
    ),
  );
  if (isProduction(env) && url.hostname.endsWith(".invalid")) {
    throw new Error(
      "A production build needs the site's real address. Set NEXT_PUBLIC_SITE_URL, " +
        "or siteUrl in apps/malusi-site/core/src/content/data/settings.ts.",
    );
  }
  return url;
};
