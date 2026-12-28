import SchemaBuilder from "@pothos/core";
import ScopeAuthPlugin from "@pothos/plugin-scope-auth";
import { type AuthContext, CurrentUser, hasPermission, type Permission } from "@repo/auth";
import { Cause, Effect, Exit, type ManagedRuntime } from "effect";
import { GraphQLError } from "graphql";
import { DateTimeISOResolver, JSONObjectResolver } from "graphql-scalars";
import { type ApiErrorOptions, toGraphQLError } from "./errors";

/**
 * Generic GraphQL factory. It knows nothing about any product's schema — it only
 * wires the scalars, auth-aware field builders, and the Effect bridge. A domain
 * package calls `createApi<R>()` with its own service environment `R` (the set of
 * Effect services provided by its `ManagedRuntime`) to get a typed builder.
 */

export interface GraphQLContext<R> {
  readonly auth: AuthContext;
  readonly runtime: ManagedRuntime.ManagedRuntime<R, never>;
}

/**
 * The `SchemaTypes` every product's builder is instantiated with.
 *
 * `DefaultFieldNullability: false` is not cosmetic. Pothos v4 defaults fields to
 * *nullable* (`defaultFieldNullability ?? options.defaults !== "v3"`), which would
 * make every field in every product's schema optional and push a wall of optional
 * chaining onto the clients. This restores the tRPC-era semantics: a field is
 * non-null unless it says otherwise.
 */
export interface ApiSchemaTypes<R> {
  Context: GraphQLContext<R>;
  /**
   * - `authenticated`: a signed-in user (an API key has no user, so it never passes).
   * - `org`: an active organization — a session's verified `org_id`, or an API key's.
   * - `permission`: `org`, holding the named permission (an API key: within its scopes).
   *
   * Scopes are opt-in per field, so a field that only says `authenticated` keeps
   * working whatever organization is active.
   */
  AuthScopes: { authenticated: boolean; org: boolean; permission: Permission };
  AuthContexts: {
    authenticated: GraphQLContext<R> & { auth: AuthContext & { userId: string } };
    org: GraphQLContext<R> & { auth: AuthContext & { orgId: string } };
    permission: GraphQLContext<R> & { auth: AuthContext & { orgId: string } };
  };
  DefaultFieldNullability: false;
  DefaultInputFieldRequiredness: false;
  Scalars: {
    DateTime: { Input: Date; Output: Date };
    JSONObject: {
      Input: Readonly<Record<string, string>>;
      Output: Readonly<Record<string, unknown>>;
    };
  };
}

export function createApi<R>(options: ApiErrorOptions = {}) {
  const builder = new SchemaBuilder<ApiSchemaTypes<R>>({
    plugins: [ScopeAuthPlugin],
    defaultFieldNullability: false,
    scopeAuth: {
      authScopes: (ctx) => ({
        authenticated: ctx.auth.userId !== null,
        org: ctx.auth.orgId !== null,
        permission: (permission) => hasPermission(ctx.auth, permission),
      }),
      // Signed out is UNAUTHENTICATED; known but not allowed is FORBIDDEN. The
      // message never says which scope failed.
      unauthorizedError: (_parent, ctx) =>
        ctx.auth.authMethod === "anonymous"
          ? new GraphQLError("Not authenticated", { extensions: { code: "UNAUTHENTICATED" } })
          : new GraphQLError("Forbidden", { extensions: { code: "FORBIDDEN" } }),
    },
  });

  // superjson used to carry these across the wire; without it they need real scalars.
  // `DateTimeISO` rather than `DateTime` because the latter also accepts unix
  // timestamps on input, which nothing here wants.
  builder.addScalarType("DateTime", DateTimeISOResolver);
  builder.addScalarType("JSONObject", JSONObjectResolver);

  /**
   * Run an Effect program from inside a resolver. Provides `CurrentUser` from the
   * request auth, executes on the app runtime, and maps failures to `GraphQLError`.
   */
  const runEffect = async <A, E>(
    ctx: GraphQLContext<R>,
    effect: Effect.Effect<A, E, R | CurrentUser>,
  ): Promise<A> => {
    const exit = await ctx.runtime.runPromiseExit(
      Effect.provideService(effect, CurrentUser, ctx.auth),
    );
    if (Exit.isSuccess(exit)) return exit.value;
    throw toGraphQLError(Cause.squash(exit.cause), options);
  };

  return { builder, runEffect };
}

export type Api<R> = ReturnType<typeof createApi<R>>;
