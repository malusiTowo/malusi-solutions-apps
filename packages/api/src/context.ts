import { anonymous, type AuthContext, Authenticator, readCredentials } from "@repo/auth";
import { Cause, Effect, Exit, type ManagedRuntime } from "effect";
import type { GraphQLContext } from "./builder";

/**
 * Build a GraphQL context from an incoming request + an app runtime. Products reach
 * this through `createGraphQLHandler`, passing the `ManagedRuntime` built from their
 * own service layers — which must include an `Authenticator` (see `@repo/auth`), so
 * a request is authenticated by the same configured, cached verifier every time.
 *
 * Authentication never takes a request down with it:
 * - A request with no credentials is anonymous without touching the runtime, so
 *   `health` still answers on a box with no database configured.
 * - If the runtime cannot be built (a required layer is unconfigured), the caller
 *   is anonymous and the failure is logged — never an error, never a grant.
 */
export async function createGraphQLContext<R>(opts: {
  readonly runtime: ManagedRuntime.ManagedRuntime<R | Authenticator, never>;
  readonly request?: Request;
  readonly auth?: AuthContext;
}): Promise<GraphQLContext<R>> {
  return { auth: opts.auth ?? (await authenticate(opts)), runtime: opts.runtime };
}

const authenticate = async <R>(opts: {
  readonly runtime: ManagedRuntime.ManagedRuntime<R | Authenticator, never>;
  readonly request?: Request;
}): Promise<AuthContext> => {
  const { request } = opts;
  if (request === undefined || readCredentials(request.headers).kind === "none") return anonymous;
  const exit = await opts.runtime.runPromiseExit(
    Effect.flatMap(Authenticator, (authenticator) => authenticator.authenticate(request)),
  );
  if (Exit.isSuccess(exit)) return exit.value;
  await Effect.runPromise(
    Effect.logError("auth unavailable: runtime failed to build").pipe(
      Effect.annotateLogs({ cause: Cause.pretty(exit.cause).slice(0, 500) }),
    ),
  );
  return anonymous;
};
