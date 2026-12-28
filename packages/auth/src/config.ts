import { Config, Context, Duration, Effect, Layer, Option, Redacted } from "effect";

/**
 * Server-side auth configuration, read once when the layer is built and never at
 * import time or per request — so `next build` needs no credentials, and a
 * request never sees a half-rotated config.
 *
 * Every field is optional: an unconfigured box still serves anonymous fields, the
 * same way `SentLive` defers a missing key to first use.
 */
export interface AuthConfigShape {
  /** `CLERK_SECRET_KEY`. Without it, session verification is off and every session is anonymous. */
  readonly secretKey: Option.Option<Redacted.Redacted<string>>;
  /** `CLERK_PUBLISHABLE_KEY`, falling back to `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. */
  readonly publishableKey: Option.Option<string>;
  /**
   * `CLERK_JWT_KEY`: the instance's PEM public key. When set, session tokens are
   * verified without fetching JWKS, so a Clerk outage cannot slow requests down.
   */
  readonly jwtKey: Option.Option<string>;
  /**
   * `CLERK_AUTHORIZED_PARTIES`, comma-separated origins. A browser token whose
   * `azp` is not listed is rejected; native tokens carry no `azp` and pass.
   */
  readonly authorizedParties: ReadonlyArray<string>;
  /** `API_KEY_PEPPER`. When set, API keys are stored as HMAC-SHA256 under it rather than plain SHA-256. */
  readonly apiKeyPepper: Option.Option<Redacted.Redacted<string>>;
  /** Upper bound on one session verification. A timeout is a failure, never a grant. */
  readonly verifyTimeout: Duration.Duration;
}

export class AuthConfig extends Context.Tag("@repo/auth/AuthConfig")<
  AuthConfig,
  AuthConfigShape
>() {}

export const DEFAULT_VERIFY_TIMEOUT = Duration.seconds(5);

const nonEmpty = (value: Option.Option<string>): Option.Option<string> =>
  Option.filter(
    Option.map(value, (v) => v.trim()),
    (v) => v !== "",
  );

const optionalString = (name: string) =>
  Config.option(Config.string(name)).pipe(Config.map(nonEmpty));

const optionalSecret = (name: string) =>
  optionalString(name).pipe(Config.map(Option.map((value) => Redacted.make(value))));

export const authConfigFromEnv: Config.Config<AuthConfigShape> = Config.all({
  secretKey: optionalSecret("CLERK_SECRET_KEY"),
  publishableKey: Config.all([
    optionalString("CLERK_PUBLISHABLE_KEY"),
    optionalString("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"),
  ]).pipe(Config.map(([server, client]) => Option.orElse(server, () => client))),
  // PEM keys are usually stored with literal "\n" escapes in one-line env files.
  jwtKey: optionalString("CLERK_JWT_KEY").pipe(
    Config.map(Option.map((key) => key.replaceAll("\\n", "\n"))),
  ),
  authorizedParties: optionalString("CLERK_AUTHORIZED_PARTIES").pipe(
    Config.map((value) =>
      Option.match(value, {
        onNone: (): ReadonlyArray<string> => [],
        onSome: (list) =>
          list
            .split(",")
            .map((origin) => origin.trim())
            .filter((origin) => origin !== ""),
      }),
    ),
  ),
  apiKeyPepper: optionalSecret("API_KEY_PEPPER"),
  verifyTimeout: Config.succeed(DEFAULT_VERIFY_TIMEOUT),
});

/** Reads the variables above when the layer is constructed. */
export const AuthConfigLive: Layer.Layer<AuthConfig> = Layer.effect(
  AuthConfig,
  Effect.orDie(authConfigFromEnv),
);

export interface AuthConfigInput {
  readonly secretKey?: string;
  readonly publishableKey?: string;
  readonly jwtKey?: string;
  readonly authorizedParties?: ReadonlyArray<string>;
  readonly apiKeyPepper?: string;
  readonly verifyTimeout?: Duration.DurationInput;
}

/** An explicit config, for tests and scripts. */
export const makeAuthConfig = (input: AuthConfigInput = {}): AuthConfigShape => ({
  secretKey: Option.map(nonEmpty(Option.fromNullable(input.secretKey)), Redacted.make),
  publishableKey: nonEmpty(Option.fromNullable(input.publishableKey)),
  jwtKey: nonEmpty(Option.fromNullable(input.jwtKey)),
  authorizedParties: input.authorizedParties ?? [],
  apiKeyPepper: Option.map(nonEmpty(Option.fromNullable(input.apiKeyPepper)), Redacted.make),
  verifyTimeout: Duration.decode(input.verifyTimeout ?? DEFAULT_VERIFY_TIMEOUT),
});

export const layerAuthConfig = (input: AuthConfigInput = {}): Layer.Layer<AuthConfig> =>
  Layer.succeed(AuthConfig, makeAuthConfig(input));
