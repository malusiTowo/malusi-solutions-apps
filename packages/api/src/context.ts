import { anonymous, type AuthContext, Authenticator } from "@repo/auth";
import { Effect, type ManagedRuntime } from "effect";
import type { GraphQLContext } from "./builder";

/**
 * Build a GraphQL context from an incoming request + an app runtime. Products reach
 * this through `createGraphQLHandler`, passing the `ManagedRuntime` built from their
 * own service layers — which must include an `Authenticator` (see `@repo/auth`), so
 * a request is authenticated by the same configured, cached verifier every time.
 */
export async function createGraphQLContext<R>(opts: {
  readonly runtime: ManagedRuntime.ManagedRuntime<R | Authenticator, never>;
  readonly request?: Request;
  readonly auth?: AuthContext;
}): Promise<GraphQLContext<R>> {
  const { request } = opts;
  const auth =
    opts.auth ??
    (request === undefined
      ? anonymous
      : await opts.runtime.runPromise(
          Effect.flatMap(Authenticator, (authenticator) => authenticator.authenticate(request)),
        ));
  return { auth, runtime: opts.runtime };
}
