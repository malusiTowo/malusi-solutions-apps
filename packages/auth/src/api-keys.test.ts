import { createHash } from "node:crypto";
import { Effect, Either, Exit, Layer, Option, Redacted, TestClock, TestContext } from "effect";
import { describe, expect, it } from "vitest";
import { hashApiKey } from "./api-key-format";
import {
  type ApiKeyLookup,
  type ApiKeyRecord,
  ApiKeyService,
  ApiKeyServiceLive,
  ApiKeyStore,
  ApiKeyStoreError,
  type ApiKeyStoreShape,
} from "./api-keys";
import { makeAuthenticator } from "./authenticator";
import { layerAuthConfig, makeAuthConfig } from "./config";
import { anonymous, type AuthContext, CurrentUser, sessionAuth } from "./context";
import { RolePermissions } from "./permissions";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

interface Row extends Mutable<ApiKeyRecord> {
  keyHash: string;
}

/** An in-memory store with the same contract as a product's table-backed one. */
const memoryStore = (options: { inactiveOrgs?: ReadonlyArray<string> } = {}) => {
  const rows: Array<Row> = [];
  const calls = { findByHash: 0, touch: 0 };
  const faults = { findByHash: false, touch: false };
  let next = 0;
  const publicView = ({ keyHash: _hash, ...record }: Row): ApiKeyRecord => record;

  const store: ApiKeyStoreShape = {
    insert: (record, { maxActive, now }) =>
      Effect.sync(() => {
        const active = rows.filter(
          (row) =>
            row.orgId === record.orgId &&
            row.revokedAt === null &&
            (row.expiresAt === null || row.expiresAt > now),
        ).length;
        if (active >= maxActive) return { _tag: "LimitReached" as const };
        const row: Row = {
          ...record,
          scopes: [...record.scopes],
          id: `key_${++next}`,
          createdAt: now,
          revokedAt: null,
          lastUsedAt: null,
        };
        rows.push(row);
        return { _tag: "Inserted" as const, key: publicView(row) };
      }),
    findByHash: (keyHash) =>
      Effect.suspend(() => {
        calls.findByHash += 1;
        if (faults.findByHash) {
          return Effect.fail(new ApiKeyStoreError({ operation: "find", cause: "down" }));
        }
        const row = rows.find((candidate) => candidate.keyHash === keyHash);
        return Effect.succeed(
          row === undefined
            ? Option.none<ApiKeyLookup>()
            : Option.some({
                ...row,
                orgActive: !(options.inactiveOrgs ?? []).includes(row.orgId),
                plan: "pro",
              }),
        );
      }),
    list: (orgId) => Effect.sync(() => rows.filter((row) => row.orgId === orgId).map(publicView)),
    revoke: (orgId, id, at) =>
      Effect.sync(() => {
        const row = rows.find((candidate) => candidate.id === id && candidate.orgId === orgId);
        if (row === undefined) return Option.none();
        if (row.revokedAt === null) row.revokedAt = at;
        return Option.some(publicView(row));
      }),
    touch: (orgId, id, at) =>
      Effect.suspend(() => {
        calls.touch += 1;
        if (faults.touch)
          return Effect.fail(new ApiKeyStoreError({ operation: "touch", cause: "x" }));
        const row = rows.find((candidate) => candidate.id === id && candidate.orgId === orgId);
        if (row !== undefined) row.lastUsedAt = at;
        return Effect.void;
      }),
  };
  return { store, rows, calls, faults };
};

const admin = (orgId = "org_acme"): AuthContext =>
  sessionAuth({
    userId: "user_admin",
    sessionId: "sess_admin",
    orgId,
    orgRole: "admin",
    orgPermissions: RolePermissions.admin,
  });

const member = sessionAuth({
  userId: "user_member",
  sessionId: "sess_member",
  orgId: "org_acme",
  orgRole: "member",
  orgPermissions: RolePermissions.member,
});

const setup = (
  options: { pepper?: string; maxActivePerOrg?: number; inactiveOrgs?: ReadonlyArray<string> } = {},
) => {
  const memory = memoryStore(options);
  const layer = ApiKeyServiceLive({ maxActivePerOrg: options.maxActivePerOrg ?? 25 }).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(ApiKeyStore, memory.store),
        layerAuthConfig(options.pepper === undefined ? {} : { apiKeyPepper: options.pepper }),
      ),
    ),
  );
  const run = <A, E>(effect: Effect.Effect<A, E, ApiKeyService | CurrentUser>, auth: AuthContext) =>
    Effect.runPromiseExit(
      effect.pipe(
        Effect.provideService(CurrentUser, auth),
        Effect.provide(layer),
        Effect.provide(TestContext.TestContext),
      ),
    );
  const service = <A, E>(
    f: (s: typeof ApiKeyService.Service) => Effect.Effect<A, E, CurrentUser>,
  ) => Effect.flatMap(ApiKeyService, f);
  return { ...memory, layer, run, service };
};

const create = (
  scopes: Array<
    "org:read" | "members:manage" | "billing:manage" | "api_keys:manage" | "org:delete"
  > = ["org:read"],
  extra: { name?: string; expiresAt?: Date | null } = {},
) =>
  Effect.flatMap(ApiKeyService, (keys) =>
    keys.create({
      name: extra.name ?? "ERP sync",
      scopes,
      environment: "live",
      expiresAt: extra.expiresAt ?? null,
    }),
  );

const authenticate = (token: string) =>
  Effect.flatMap(ApiKeyService, (keys) => keys.authenticate(token));

const value = <A, E>(exit: Exit.Exit<A, E>): A => {
  if (Exit.isFailure(exit)) throw new Error(`expected success: ${String(exit.cause)}`);
  return exit.value;
};

const failure = <A, E>(exit: Exit.Exit<A, E>): unknown =>
  Exit.isFailure(exit) && exit.cause._tag === "Fail" ? exit.cause.error : undefined;

describe("creating keys", () => {
  it("returns the plaintext once and stores only its hash, prefix and last four", async () => {
    const { run, rows } = setup();
    const created = value(await run(create(["org:read", "billing:manage"]), admin()));
    const token = Redacted.value(created.secret);

    expect(token).toMatch(/^mso_live_[A-Za-z0-9_-]{43}$/);
    expect(created.key).toMatchObject({
      orgId: "org_acme",
      prefix: "mso_live_",
      lastFour: token.slice(-4),
      scopes: ["org:read", "billing:manage"],
      createdBy: "user_admin",
    });
    expect(created.key).not.toHaveProperty("keyHash");
    expect(rows[0]?.keyHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(token.slice("mso_live_".length, -4));
    expect(String(created.secret)).not.toContain(token);
  });

  it("is refused to members, API keys and anonymous callers", async () => {
    const { run } = setup();
    expect(failure(await run(create(), member))).toMatchObject({ _tag: "ForbiddenError" });
    expect(failure(await run(create(), anonymous))).toMatchObject({ _tag: "UnauthorizedError" });
    const signedInNoOrg = sessionAuth({ userId: "user_x", sessionId: "sess_x" });
    expect(failure(await run(create(), signedInNoOrg))).toMatchObject({ _tag: "ForbiddenError" });
  });

  it("never grants more than the creator holds, nor anything non-delegable", async () => {
    const { run } = setup();
    for (const scopes of [
      ["api_keys:manage"],
      ["org:delete"],
      [],
      ["org:read", "org:delete"],
    ] as const) {
      expect(failure(await run(create([...scopes]), admin()))).toMatchObject({
        _tag: "ApiKeyError",
        reason: "invalid_request",
      });
    }
    const limitedAdmin = sessionAuth({
      userId: "user_a",
      sessionId: "s",
      orgId: "org_acme",
      orgRole: null,
      orgPermissions: ["api_keys:manage", "org:read"],
    });
    expect(failure(await run(create(["billing:manage"]), limitedAdmin))).toMatchObject({
      reason: "invalid_request",
    });
  });

  it("validates the name and expiry", async () => {
    const { run } = setup();
    for (const name of ["", "   ", "x".repeat(65), "bad\u0000name"]) {
      expect(failure(await run(create(["org:read"], { name }), admin()))).toMatchObject({
        reason: "invalid_request",
      });
    }
    expect(
      failure(await run(create(["org:read"], { expiresAt: new Date(-1) }), admin())),
    ).toMatchObject({ reason: "invalid_request" });
    // QA finding: an Invalid Date compared false and slipped through as "not past".
    for (const expiresAt of [new Date(Number.NaN), new Date("not a date")]) {
      expect(failure(await run(create(["org:read"], { expiresAt }), admin()))).toMatchObject({
        reason: "invalid_request",
      });
    }
    expect(
      value(await run(create(["org:read"], { name: "  Zoë’s ERP 🚀 " }), admin())).key.name,
    ).toBe("Zoë’s ERP 🚀");
  });

  it("caps active keys per organization", async () => {
    const { run } = setup({ maxActivePerOrg: 2 });
    value(await run(create(), admin()));
    const second = value(await run(create(), admin()));
    expect(failure(await run(create(), admin()))).toMatchObject({ reason: "rate_limited" });
    // Another organization has its own allowance.
    value(await run(create(), admin("org_other")));
    // Revoking frees a slot.
    value(
      await run(
        Effect.flatMap(ApiKeyService, (keys) => keys.revoke(second.key.id)),
        admin(),
      ),
    );
    value(await run(create(), admin()));
  });
});

describe("authenticating with a key", () => {
  it("acts for its organization with exactly its scopes, and records last use", async () => {
    const { run, rows } = setup();
    const token = Redacted.value(value(await run(create(["org:read"]), admin())).secret);
    const result = value(await run(authenticate(token), anonymous));
    expect(Either.getOrThrow(result)).toMatchObject({
      authMethod: "api_key",
      userId: null,
      orgId: "org_acme",
      orgPermissions: ["org:read"],
      plan: "pro",
    });
    expect(rows[0]?.lastUsedAt).not.toBeNull();
  });

  it("rejects malformed keys without touching the store", async () => {
    const { run, calls } = setup();
    const token = Redacted.value(value(await run(create(), admin())).secret);
    for (const candidate of [
      `${token}\n`,
      ` ${token}`,
      token.slice(0, -1),
      token.replace("mso_live_", "mso_prod_"),
      token.replace("mso_", "sk_"),
      "",
      "mso_live_' OR '1'='1",
    ]) {
      expect(value(await run(authenticate(candidate), anonymous))).toEqual(
        Either.left("malformed"),
      );
    }
    expect(calls.findByHash).toBe(0);
  });

  it("rejects an unknown key, and a store row whose hash does not match", async () => {
    const { run, rows } = setup();
    const token = Redacted.value(value(await run(create(), admin())).secret);
    const other = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    expect(value(await run(authenticate(other), anonymous))).toEqual(Either.left("unknown"));
    const row = rows[0];
    if (row !== undefined) row.keyHash = row.keyHash.replace(/^./, (c) => (c === "0" ? "1" : "0"));
    expect(value(await run(authenticate(token), anonymous))).toEqual(Either.left("unknown"));
  });

  it("rejects a revoked key, and a revoke from another organization does nothing", async () => {
    const { run } = setup();
    const created = value(await run(create(), admin()));
    const token = Redacted.value(created.secret);
    const revokeIt = Effect.flatMap(ApiKeyService, (keys) => keys.revoke(created.key.id));

    expect(Option.isNone(value(await run(revokeIt, admin("org_other"))))).toBe(true);
    expect(Either.isRight(value(await run(authenticate(token), anonymous)))).toBe(true);

    expect(Option.getOrThrow(value(await run(revokeIt, admin()))).revokedAt).not.toBeNull();
    expect(value(await run(authenticate(token), anonymous))).toEqual(Either.left("revoked"));
  });

  it("rejects a key once it has expired", async () => {
    const { layer } = setup();
    const program = Effect.gen(function* () {
      yield* TestClock.adjust("1 hour");
      const keys = yield* ApiKeyService;
      const created = yield* keys
        .create({
          name: "short-lived",
          scopes: ["org:read"],
          environment: "test",
          expiresAt: new Date(2 * 60 * 60 * 1000),
        })
        .pipe(Effect.provideService(CurrentUser, admin()));
      const token = Redacted.value(created.secret);
      const before = yield* keys.authenticate(token);
      yield* TestClock.adjust("2 hours");
      const after = yield* keys.authenticate(token);
      return { before, after };
    });
    const { before, after } = await Effect.runPromise(
      program.pipe(Effect.provide(layer), Effect.provide(TestContext.TestContext)),
    );
    expect(Either.isRight(before)).toBe(true);
    expect(after).toEqual(Either.left("expired"));
  });

  it("rejects keys of an organization that no longer exists", async () => {
    const { run } = setup({ inactiveOrgs: ["org_acme"] });
    const token = Redacted.value(value(await run(create(), admin())).secret);
    expect(value(await run(authenticate(token), anonymous))).toEqual(
      Either.left("organization_inactive"),
    );
  });

  it("drops scopes that are no longer delegable even if the stored row has them", async () => {
    const { run, rows } = setup();
    const token = Redacted.value(value(await run(create(["org:read"]), admin())).secret);
    const row = rows[0];
    if (row !== undefined) row.scopes = ["org:read", "api_keys:manage", "org:delete", "made:up"];
    const auth = Either.getOrThrow(value(await run(authenticate(token), anonymous)));
    expect(auth.orgPermissions).toEqual(["org:read"]);
  });

  it("is unavailable, not granted, when the store is down; a failed touch still authenticates", async () => {
    const { run, faults } = setup();
    const token = Redacted.value(value(await run(create(), admin())).secret);
    faults.touch = true;
    expect(Either.isRight(value(await run(authenticate(token), anonymous)))).toBe(true);
    faults.findByHash = true;
    expect(value(await run(authenticate(token), anonymous))).toEqual(
      Either.left("store_unavailable"),
    );
  });

  it("hashes under the pepper when one is configured", async () => {
    const peppered = setup({ pepper: "pepper-secret" });
    const token = Redacted.value(value(await peppered.run(create(), admin())).secret);
    expect(peppered.rows[0]?.keyHash).toBe(
      hashApiKey(token, Option.some(Redacted.make("pepper-secret"))),
    );
    expect(peppered.rows[0]?.keyHash).not.toBe(createHash("sha256").update(token).digest("hex"));
  });
});

describe("the authenticator with API keys", () => {
  const withKeys = async (setupResult: ReturnType<typeof setup>) => {
    const keys = await Effect.runPromise(
      Effect.provide(ApiKeyService, setupResult.layer).pipe(
        Effect.provide(TestContext.TestContext),
      ),
    );
    return makeAuthenticator(makeAuthConfig(), Option.some(keys));
  };

  it("accepts x-api-key and Authorization: Bearer", async () => {
    const env = setup();
    const token = Redacted.value(value(await env.run(create(), admin())).secret);
    const authenticator = await withKeys(env);
    const variants: ReadonlyArray<Record<string, string>> = [
      { "x-api-key": token },
      { authorization: `Bearer ${token}` },
    ];
    for (const headers of variants) {
      const auth = await Effect.runPromise(
        authenticator.authenticate(new Request("http://api/graphql", { headers })),
      );
      expect(auth).toMatchObject({ authMethod: "api_key", orgId: "org_acme" });
    }
  });

  it("throttles repeated failures from one address before they reach the store", async () => {
    const env = setup();
    const authenticator = await withKeys(env);
    const attempt = (address: string) =>
      Effect.runPromise(
        authenticator.authenticate(
          new Request("http://api/graphql", {
            headers: { "x-api-key": `mso_live_${"A".repeat(43)}`, "x-forwarded-for": address },
          }),
        ),
      );
    for (let i = 0; i < 40; i++) expect(await attempt("203.0.113.7")).toEqual(anonymous);
    expect(env.calls.findByHash).toBe(30);
    await attempt("198.51.100.1");
    expect(env.calls.findByHash).toBe(31);
  });
});
