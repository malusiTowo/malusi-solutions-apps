import { Context, Data, Effect, Layer, Schema } from "effect";

/** `rejected`: the visitor didn't pass. Anything else is ours or Cloudflare's to fix. */
export class ChallengeError extends Data.TaggedError("ChallengeError")<{
  readonly reason: "rejected" | "unavailable" | "bad_secret";
}> {}

export class Challenge extends Context.Tag("@mso-site/core/Challenge")<
  Challenge,
  { readonly verify: (token: string | undefined) => Effect.Effect<void, ChallengeError> }
>() {}

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const Verdict = Schema.Struct({
  success: Schema.Boolean,
  "error-codes": Schema.optionalWith(Schema.Array(Schema.String), { default: () => [] }),
});

const fail = (reason: ChallengeError["reason"]) => new ChallengeError({ reason });

const refusal = (codes: readonly string[]): ChallengeError => {
  if (codes.some((code) => code.endsWith("-input-secret"))) return fail("bad_secret");
  return fail(codes.includes("internal-error") ? "unavailable" : "rejected");
};

/** Cloudflare Turnstile. An answer that can't be had counts as a failure, never as a pass. */
export const turnstileLayer = (secret: string): Layer.Layer<Challenge> =>
  Layer.succeed(Challenge, {
    verify: (token) =>
      token === undefined || token === ""
        ? Effect.fail(fail("rejected"))
        : Effect.tryPromise({
            try: async (signal) => {
              const response = await fetch(VERIFY_URL, {
                method: "POST",
                body: new URLSearchParams({ secret, response: token }),
                signal,
              });
              return Schema.decodeUnknownSync(Verdict)(await response.json());
            },
            catch: () => fail("unavailable"),
          }).pipe(
            Effect.timeoutFail({ duration: "4 seconds", onTimeout: () => fail("unavailable") }),
            Effect.flatMap((verdict) =>
              verdict.success ? Effect.void : Effect.fail(refusal(verdict["error-codes"])),
            ),
          ),
  });

/** Turnstile isn't configured, so the other spam controls stand alone. */
export const NoChallenge: Layer.Layer<Challenge> = Layer.succeed(Challenge, {
  verify: () => Effect.void,
});
