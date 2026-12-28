import { Config, Context, Effect, Either, Layer, Option } from "effect";

/**
 * Where Checkout and the portal may send a customer back to, and how often a
 * tenant may open them.
 *
 * A return URL is either omitted (the default under the app's URL is used) or
 * an absolute `http(s)` URL whose origin is allow-listed. Anything else — a
 * different host, credentials in the URL, a `javascript:` URL — is refused, so a
 * billing mutation can never be turned into an open redirect.
 */

export interface SessionLimiter {
  /** Counts an attempt for `key`; false once its window is used up. */
  readonly take: (key: string, now: number) => boolean;
}

export interface BillingConfigShape {
  /** The deployed app's origin + path, e.g. `https://habitual.app`. */
  readonly appUrl: URL | null;
  readonly portalReturnUrl: URL | null;
  /** Origins (scheme + host + port) a return URL may point at. */
  readonly allowedOrigins: ReadonlyArray<string>;
  readonly sessionLimiter: SessionLimiter;
}

export class BillingConfig extends Context.Tag("@repo/payments/BillingConfig")<
  BillingConfig,
  BillingConfigShape
>() {}

export interface SessionLimiterOptions {
  /** Sessions per tenant per window. Checkout and the portal share the budget. */
  readonly limit?: number;
  readonly windowMs?: number;
  readonly maxKeys?: number;
}

/**
 * Fixed window per key, in memory and per instance: it stops one tenant from
 * scripting thousands of Stripe sessions through one warm instance, not a
 * distributed flood. Bounded, oldest key evicted first.
 */
export const makeSessionLimiter = (options: SessionLimiterOptions = {}): SessionLimiter => {
  const limit = options.limit ?? 10;
  const windowMs = options.windowMs ?? 60_000;
  const maxKeys = options.maxKeys ?? 10_000;
  const windows = new Map<string, { start: number; count: number }>();

  return {
    take: (key, now) => {
      const entry = windows.get(key);
      if (entry !== undefined && now - entry.start < windowMs) {
        if (entry.count >= limit) return false;
        entry.count += 1;
        return true;
      }
      windows.delete(key);
      if (windows.size >= maxKeys) {
        const oldest = windows.keys().next();
        if (oldest.done !== true) windows.delete(oldest.value);
      }
      windows.set(key, { start: now, count: 1 });
      return true;
    },
  };
};

const parseUrl = (value: string | undefined | null): URL | null => {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
};

export interface BillingConfigInput {
  readonly appUrl?: string | undefined;
  readonly portalReturnUrl?: string | undefined;
  /** Further allowed origins, e.g. a marketing site that links to checkout. */
  readonly extraOrigins?: ReadonlyArray<string>;
  readonly limiter?: SessionLimiterOptions;
}

export const makeBillingConfig = (input: BillingConfigInput = {}): BillingConfigShape => {
  const appUrl = parseUrl(input.appUrl);
  const portalReturnUrl = parseUrl(input.portalReturnUrl);
  const origins = [appUrl, portalReturnUrl, ...(input.extraOrigins ?? []).map(parseUrl)]
    .filter((url): url is URL => url !== null)
    .map((url) => url.origin);
  return {
    appUrl,
    portalReturnUrl,
    allowedOrigins: [...new Set(origins)],
    sessionLimiter: makeSessionLimiter(input.limiter),
  };
};

export type RedirectFailure = "invalid_redirect" | "no_app_url";

/** Bounded well under any browser's limit; a longer one is not a return URL we issued. */
export const MAX_REDIRECT_LENGTH = 2048;

/**
 * The URL to send a customer back to: `requested` if it is allowed, otherwise
 * `fallbackPath` under the app URL. A requested URL that is not allowed is an
 * error, not silently replaced — the client asked for something specific.
 */
export const resolveRedirect = (
  config: BillingConfigShape,
  requested: string | null | undefined,
  fallback: URL | string,
): Either.Either<string, RedirectFailure> => {
  if (requested === null || requested === undefined || requested.trim() === "") {
    if (fallback instanceof URL) return Either.right(fallback.toString());
    if (config.appUrl === null) return Either.left("no_app_url");
    return Either.right(new URL(fallback, config.appUrl).toString());
  }
  if (requested.length > MAX_REDIRECT_LENGTH) return Either.left("invalid_redirect");
  const url = parseUrl(requested);
  if (url === null || url.username !== "" || url.password !== "") {
    return Either.left("invalid_redirect");
  }
  return config.allowedOrigins.includes(url.origin)
    ? Either.right(url.toString())
    : Either.left("invalid_redirect");
};

/**
 * Reads `NEXT_PUBLIC_APP_URL` and the optional `STRIPE_PORTAL_RETURN_URL` when
 * the layer is built. Both are optional: without an app URL a caller must pass
 * explicit return URLs, and with no allowed origin every one is refused.
 */
export const BillingConfigLive: Layer.Layer<BillingConfig> = Layer.effect(
  BillingConfig,
  Effect.gen(function* () {
    const appUrl = yield* Config.option(Config.string("NEXT_PUBLIC_APP_URL"));
    const portalReturnUrl = yield* Config.option(Config.string("STRIPE_PORTAL_RETURN_URL"));
    return makeBillingConfig({
      appUrl: Option.getOrUndefined(appUrl),
      portalReturnUrl: Option.getOrUndefined(portalReturnUrl),
    });
  }).pipe(Effect.orElseSucceed(() => makeBillingConfig())),
);

export const layerBillingConfig = (input: BillingConfigInput): Layer.Layer<BillingConfig> =>
  Layer.sync(BillingConfig, () => makeBillingConfig(input));
