import { Context, Data, Duration, Effect, Layer, Schedule } from "effect";

/**
 * Outbound HTTP for source connectors. The only hosts it will ever call are the
 * fixed ones below: user input reaches a URL only as an encoded parameter or a
 * validated path segment, never as a host. Redirects are refused (a redirect could
 * point anywhere), responses are size- and time-limited, and each host is called no
 * faster than `MIN_INTERVAL_MS`.
 */
export const ALLOWED_HOSTS = [
  "hacker-news.firebaseio.com",
  "hn.algolia.com",
  "itunes.apple.com",
] as const;

export const USER_AGENT =
  "MSO-IdeaDiscovery-Prototype/0.1 (+internal research tool; polite, cached, low volume)";
export const MIN_INTERVAL_MS = 250;
export const TIMEOUT_MS = 10_000;
export const MAX_BYTES = 2_000_000;

export class SourceFetchError extends Data.TaggedError("SourceFetchError")<{
  readonly reason:
    | "host_not_allowed"
    | "timeout"
    | "http"
    | "rate_limited"
    | "too_large"
    | "invalid_json"
    | "network";
  readonly message: string;
  readonly status?: number;
}> {}

export const isAllowedUrl = (url: URL): boolean =>
  url.protocol === "https:" &&
  url.port === "" &&
  url.username === "" &&
  url.password === "" &&
  (ALLOWED_HOSTS as ReadonlyArray<string>).includes(url.hostname);

export class SourceHttp extends Context.Tag("@idea-discovery/core/SourceHttp")<
  SourceHttp,
  { readonly getJson: (url: URL) => Effect.Effect<unknown, SourceFetchError> }
>() {}

const retryable = (e: SourceFetchError) =>
  e.reason === "rate_limited" ||
  e.reason === "timeout" ||
  e.reason === "network" ||
  (e.reason === "http" && (e.status ?? 0) >= 500);

export const makeSourceHttp = (fetchImpl: typeof fetch = fetch) => {
  const nextSlot = new Map<string, number>();
  const cache = new Map<string, { at: number; body: unknown }>();
  const CACHE_MS = 5 * 60_000;

  const waitForSlot = (host: string) =>
    Effect.suspend(() => {
      const now = Date.now();
      const slot = Math.max(now, nextSlot.get(host) ?? 0);
      nextSlot.set(host, slot + MIN_INTERVAL_MS);
      return Effect.sleep(Duration.millis(slot - now));
    });

  const once = (url: URL) =>
    Effect.tryPromise({
      try: async (signal) => {
        const response = await fetchImpl(url, {
          headers: { "user-agent": USER_AGENT, accept: "application/json" },
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
        });
        if (response.status === 429)
          throw new SourceFetchError({
            reason: "rate_limited",
            message: "Rate limited",
            status: 429,
          });
        if (!response.ok)
          throw new SourceFetchError({
            reason: "http",
            message: `HTTP ${response.status}`,
            status: response.status,
          });
        const declared = Number(response.headers.get("content-length") ?? 0);
        if (declared > MAX_BYTES)
          throw new SourceFetchError({ reason: "too_large", message: "Response too large" });
        const text = await response.text();
        if (text.length > MAX_BYTES)
          throw new SourceFetchError({ reason: "too_large", message: "Response too large" });
        try {
          return JSON.parse(text) as unknown;
        } catch {
          throw new SourceFetchError({ reason: "invalid_json", message: "Response was not JSON" });
        }
      },
      catch: (cause) => {
        if (cause instanceof SourceFetchError) return cause;
        const name = (cause as { name?: string } | null)?.name;
        return name === "TimeoutError" || name === "AbortError"
          ? new SourceFetchError({ reason: "timeout", message: "Request timed out" })
          : new SourceFetchError({ reason: "network", message: "Network error" });
      },
    });

  const getJson = (url: URL): Effect.Effect<unknown, SourceFetchError> => {
    if (!isAllowedUrl(url)) {
      return Effect.fail(
        new SourceFetchError({
          reason: "host_not_allowed",
          message: `Refused to call ${url.hostname}`,
        }),
      );
    }
    const key = url.toString();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return Effect.succeed(hit.body);
    return waitForSlot(url.hostname).pipe(
      Effect.zipRight(once(url)),
      Effect.retry({
        while: retryable,
        schedule: Schedule.exponential(Duration.millis(800)).pipe(
          Schedule.intersect(Schedule.recurs(2)),
        ),
      }),
      Effect.tap((body) => Effect.sync(() => cache.set(key, { at: Date.now(), body }))),
    );
  };

  return { getJson };
};

export const SourceHttpLive: Layer.Layer<SourceHttp> = Layer.sync(SourceHttp, () =>
  makeSourceHttp(),
);
