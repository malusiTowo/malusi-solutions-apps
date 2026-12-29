import { Clock, Context, Effect, Either, Layer, Metric, Option } from "effect";
import { ApiKeyService, type ApiKeyServiceShape } from "./api-keys";
import { AuthConfig, type AuthConfigInput, type AuthConfigShape, makeAuthConfig } from "./config";
import { anonymous, type AuthContext } from "./context";
import { readCredentials } from "./credentials";
import { clerkClientFor, type SessionOutcome, verifySession } from "./session";
import { clientAddress, type FailureThrottle, makeFailureThrottle } from "./throttle";

/**
 * Request → `AuthContext`.
 *
 * Every failure resolves to `anonymous`, so a bad credential can never grant more
 * than no credential. What differs is observability: a request that presented
 * nothing is not an event, while one whose session or key failed verification is
 * logged (reason only — never the token) and counted on
 * `auth_verification_failures`, tagged by method and reason.
 */
export interface AuthenticatorShape {
  readonly authenticate: (request: Request) => Effect.Effect<AuthContext>;
}

export class Authenticator extends Context.Tag("@repo/auth/Authenticator")<
  Authenticator,
  AuthenticatorShape
>() {}

export const verificationFailures = Metric.counter("auth_verification_failures", {
  description: "Requests that presented credentials which failed verification",
  incremental: true,
});

export type FailureMethod = "session" | "api_key" | "header";

const fail = (method: FailureMethod, reason: string): Effect.Effect<AuthContext> =>
  Effect.logWarning("auth verification failed").pipe(
    Effect.annotateLogs({ method, reason }),
    Effect.zipRight(
      Metric.increment(verificationFailures).pipe(Effect.tagMetrics({ method, reason })),
    ),
    Effect.as(anonymous),
  );

export interface AuthenticatorOptions {
  readonly throttle?: FailureThrottle;
  /**
   * Replaces Clerk verification, e.g. to simulate an identity-provider outage in
   * tests. Whatever it returns is still bounded by `verifyTimeout`.
   */
  readonly verifySession?: (request: Request) => Promise<SessionOutcome>;
}

export const makeAuthenticator = (
  config: AuthConfigShape,
  apiKeys: Option.Option<ApiKeyServiceShape>,
  options: AuthenticatorOptions = {},
): AuthenticatorShape => {
  const clerk = clerkClientFor(config);
  const throttle = options.throttle ?? makeFailureThrottle();

  const verifier = Option.orElse(Option.fromNullable(options.verifySession), () =>
    Option.map(clerk, (client) => (request: Request) => verifySession(client, request, config)),
  );

  const session = (request: Request): Effect.Effect<AuthContext> =>
    Option.match(verifier, {
      // Configured without Clerk: a session cannot be verified, so it is not one.
      onNone: () => fail("session", "not_configured"),
      onSome: (verify) =>
        Effect.tryPromise(() => verify(request)).pipe(
          Effect.timeoutFail({
            duration: config.verifyTimeout,
            onTimeout: () => "timeout" as const,
          }),
          Effect.matchEffect({
            onFailure: (error) =>
              fail("session", error === "timeout" ? "timeout" : "verifier_error"),
            onSuccess: (outcome) =>
              outcome._tag === "SignedIn"
                ? Effect.succeed(outcome.auth)
                : fail("session", outcome.reason),
          }),
        ),
    });

  const apiKey = (request: Request, token: string): Effect.Effect<AuthContext> =>
    Option.match(apiKeys, {
      onNone: () => fail("api_key", "not_configured"),
      onSome: (service) =>
        Effect.gen(function* () {
          const address = clientAddress(request.headers);
          const now = yield* Clock.currentTimeMillis;
          if (throttle.isBlocked(address, now)) return yield* fail("api_key", "throttled");
          const result = yield* service.authenticate(token);
          if (Either.isRight(result)) return result.right;
          throttle.recordFailure(address, now);
          return yield* fail("api_key", result.left);
        }),
    });

  return {
    authenticate: (request) => {
      const credentials = readCredentials(request.headers);
      switch (credentials.kind) {
        case "none":
          return Effect.succeed(anonymous);
        case "malformed":
          return fail("header", credentials.reason);
        case "session":
          return session(request);
        case "api_key":
          return apiKey(request, credentials.token);
      }
    },
  };
};

/** Sessions only. */
export const AuthenticatorLive: Layer.Layer<Authenticator, never, AuthConfig> = Layer.effect(
  Authenticator,
  Effect.map(AuthConfig, (config) => makeAuthenticator(config, Option.none())),
);

/** Sessions and API keys. */
export const AuthenticatorWithApiKeysLive: Layer.Layer<
  Authenticator,
  never,
  AuthConfig | ApiKeyService
> = Layer.effect(
  Authenticator,
  Effect.gen(function* () {
    const config = yield* AuthConfig;
    const apiKeys = yield* ApiKeyService;
    return makeAuthenticator(config, Option.some(apiKeys));
  }),
);

/**
 * Promise entry point for code that has no Effect runtime. Sessions only; config
 * is explicit (there is no `process.env` fallback), and the Clerk client is still
 * cached per configuration.
 */
export const resolveAuthFromRequest = (
  request: Request,
  options: AuthConfigInput,
): Promise<AuthContext> =>
  Effect.runPromise(
    makeAuthenticator(makeAuthConfig(options), Option.none()).authenticate(request),
  );
