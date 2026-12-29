import { type DeploymentEnv, isProduction } from "@malusi-site/core/deployment";

const POSTHOG_DEFAULT = "https://us.i.posthog.com";

const originOf = (value: string | undefined): string[] =>
  value !== undefined && URL.canParse(value) ? [new URL(value).origin] : [];

/** PostHog sends events to one host and loads its code from a sibling. */
const posthogOrigins = (env: DeploymentEnv): string[] =>
  isProduction(env) && env.NEXT_PUBLIC_POSTHOG_KEY
    ? originOf(env.NEXT_PUBLIC_POSTHOG_HOST || POSTHOG_DEFAULT).flatMap((origin) => [
        origin,
        origin.replace(".i.posthog.com", "-assets.i.posthog.com"),
      ])
    : [];

/**
 * Scripts may be inline because Next writes its page data that way. A nonce would need
 * every page rendered per request; these are static, and none renders anything a visitor
 * supplied. Third parties are listed only when they are in use.
 */
const contentSecurityPolicy = (env: DeploymentEnv): string => {
  const posthog = posthogOrigins(env);
  // Vercel's comment toolbar, which only preview deployments load.
  const toolbar = env.VERCEL_ENV === "preview" ? ["https://vercel.live"] : [];
  const development = env.NODE_ENV === "development";

  const directives: Readonly<Record<string, ReadonlyArray<string>>> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(development ? ["'unsafe-eval'"] : []),
      ...posthog,
      ...toolbar,
    ],
    "style-src": ["'self'", "'unsafe-inline'", ...toolbar],
    "img-src": ["'self'", "data:", ...posthog, ...toolbar],
    "font-src": ["'self'", ...toolbar],
    "connect-src": [
      "'self'",
      ...(development ? ["ws:"] : []),
      ...posthog,
      ...originOf(env.NEXT_PUBLIC_SENTRY_DSN),
      ...toolbar,
    ],
    "frame-src": toolbar.length > 0 ? toolbar : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
};

export const responseHeaders = (env: DeploymentEnv) => [
  { key: "Content-Security-Policy", value: contentSecurityPolicy(env) },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  ...(isProduction(env) ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
];
