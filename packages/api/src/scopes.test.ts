import {
  anonymous,
  apiKeyAuth,
  ApiKeyError,
  type AuthContext,
  Authenticator,
  ForbiddenError,
  requirePermission,
  RolePermissions,
  sessionAuth,
} from "@repo/auth";
import { Effect, Layer, ManagedRuntime } from "effect";
import { graphql } from "graphql";
import { describe, expect, it } from "vitest";
import { createApi } from "./builder";
import { createGraphQLContext } from "./context";
import { toGraphQLError } from "./errors";

const runtime = ManagedRuntime.make(
  Layer.succeed(Authenticator, {
    authenticate: (request) =>
      Effect.succeed(
        request.headers.get("authorization") === "Bearer alice.jwt.token"
          ? sessionAuth({ userId: "user_alice", sessionId: "sess_alice" })
          : anonymous,
      ),
  }),
);

const { builder, runEffect } = createApi<Authenticator>();
builder.queryType({
  fields: (t) => ({
    open: t.string({ resolve: () => "open" }),
    mine: t.withAuth({ authenticated: true }).string({ resolve: (_p, _a, ctx) => ctx.auth.userId }),
    team: t.withAuth({ org: true }).string({ resolve: (_p, _a, ctx) => ctx.auth.orgId }),
    billing: t.withAuth({ permission: "billing:manage" }).string({ resolve: () => "billing" }),
    guarded: t.string({
      resolve: (_p, _a, ctx) =>
        runEffect(
          ctx,
          Effect.map(requirePermission("members:manage"), (org) => org.orgId),
        ),
    }),
  }),
});
const schema = builder.toSchema();

const as = async (auth: AuthContext, field: string) => {
  const result = await graphql({
    schema,
    source: `{ ${field} }`,
    contextValue: { auth, runtime },
  });
  return {
    data: (result.data as Record<string, unknown> | null | undefined)?.[field] ?? null,
    code: result.errors?.[0]?.extensions["code"],
    message: result.errors?.[0]?.message,
  };
};

const user = sessionAuth({ userId: "user_alice", sessionId: "sess_alice" });
const member = sessionAuth({
  userId: "user_alice",
  sessionId: "sess_alice",
  orgId: "org_acme",
  orgRole: "member",
  orgPermissions: RolePermissions.member,
});
const owner = sessionAuth({
  userId: "user_alice",
  sessionId: "sess_alice",
  orgId: "org_acme",
  orgRole: "owner",
  orgPermissions: RolePermissions.owner,
});
const key = apiKeyAuth({ apiKeyId: "key_1", orgId: "org_acme", scopes: ["billing:manage"] });

describe("auth scopes", () => {
  it("leaves unscoped fields open and keeps `authenticated` meaning a signed-in user", async () => {
    expect(await as(anonymous, "open")).toMatchObject({ data: "open" });
    expect(await as(user, "mine")).toMatchObject({ data: "user_alice" });
    expect(await as(owner, "mine")).toMatchObject({ data: "user_alice" });
    expect(await as(anonymous, "mine")).toMatchObject({ code: "UNAUTHENTICATED" });
    expect(await as(key, "mine")).toMatchObject({ code: "FORBIDDEN" });
  });

  it("org: UNAUTHENTICATED signed out, FORBIDDEN with no active org", async () => {
    expect(await as(anonymous, "team")).toMatchObject({ code: "UNAUTHENTICATED" });
    expect(await as(user, "team")).toMatchObject({ code: "FORBIDDEN", message: "Forbidden" });
    expect(await as(member, "team")).toMatchObject({ data: "org_acme" });
    expect(await as(key, "team")).toMatchObject({ data: "org_acme" });
  });

  it("permission: FORBIDDEN when the role or key scopes lack it", async () => {
    expect(await as(member, "billing")).toMatchObject({ code: "FORBIDDEN" });
    expect(await as(owner, "billing")).toMatchObject({ data: "billing" });
    expect(await as(key, "billing")).toMatchObject({ data: "billing" });
    expect(await as(anonymous, "billing")).toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("maps guard failures inside resolvers to the same codes", async () => {
    expect(await as(anonymous, "guarded")).toMatchObject({ code: "UNAUTHENTICATED" });
    expect(await as(member, "guarded")).toMatchObject({ code: "FORBIDDEN", message: "Forbidden" });
    expect(await as(owner, "guarded")).toMatchObject({ data: "org_acme" });
  });

  it("maps ForbiddenError and ApiKeyError by reason without leaking detail", () => {
    const forbidden = toGraphQLError(new ForbiddenError({ detail: "missing permission x" }));
    expect(forbidden.extensions["code"]).toBe("FORBIDDEN");
    expect(forbidden.message).toBe("Forbidden");
    const limited = toGraphQLError(new ApiKeyError({ reason: "rate_limited", detail: "limit 25" }));
    expect(limited.extensions["code"]).toBe("TOO_MANY_REQUESTS");
    expect(limited.message).not.toContain("25");
  });
});

describe("createGraphQLContext", () => {
  it("authenticates the request through the runtime's Authenticator", async () => {
    const signedIn = await createGraphQLContext({
      runtime,
      request: new Request("http://api/graphql", {
        headers: { authorization: "Bearer alice.jwt.token" },
      }),
    });
    expect(signedIn.auth.userId).toBe("user_alice");
    const nobody = await createGraphQLContext({
      runtime,
      request: new Request("http://api/graphql"),
    });
    expect(nobody.auth).toEqual(anonymous);
    expect((await createGraphQLContext({ runtime })).auth).toEqual(anonymous);
  });

  it("stays anonymous, without building the runtime, for a request with no credentials", async () => {
    let built = 0;
    const lazy = ManagedRuntime.make(
      Layer.effect(
        Authenticator,
        Effect.sync(() => {
          built += 1;
          return { authenticate: () => Effect.succeed(anonymous) };
        }),
      ),
    );
    await createGraphQLContext({ runtime: lazy, request: new Request("http://api/graphql") });
    expect(built).toBe(0);
  });

  it("degrades to anonymous when the runtime cannot be built (e.g. no DATABASE_URL)", async () => {
    const broken = ManagedRuntime.make(
      Layer.effect(Authenticator, Effect.dieMessage("Expected DATABASE_URL to exist")),
    );
    const context = await createGraphQLContext({
      runtime: broken,
      request: new Request("http://api/graphql", { headers: { "x-api-key": "mso_live_x" } }),
    });
    expect(context.auth).toEqual(anonymous);
  });
});
