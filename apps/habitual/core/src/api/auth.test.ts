import { createGraphQLContext } from "@repo/api";
import { type AuthContext, Authenticator } from "@repo/auth";
import { Effect } from "effect";
import { graphql } from "graphql";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { syncClerkEvent } from "../identity";
import { apiKeys } from "../db";
import { schema } from "./schema";
import {
  anonymousCaller,
  asMember,
  asUser,
  type GraphQLHarness,
  makeGraphQLHarness,
} from "./test-graphql";

/**
 * Organizations, roles and API keys through the real schema, resolvers, auth
 * service and PGlite — the path a client takes, end to end.
 */

let harness: GraphQLHarness;

const ACME = "org_acme";
const GLOBEX = "org_globex";
const owner = asMember("user_olu", ACME, "owner");
const admin = asMember("user_ada", ACME, "admin");
const member = asMember("user_mo", ACME, "member");
const globexAdmin = asMember("user_gil", GLOBEX, "admin");

beforeAll(async () => {
  harness = await makeGraphQLHarness();
});
afterAll(async () => {
  await harness.dispose();
});
beforeEach(async () => {
  await harness.database.pg.exec(
    "truncate habits, sms_messages, users, organizations, organization_members, api_keys",
  );
  for (const [id, name] of [
    [ACME, "Acme"],
    [GLOBEX, "Globex"],
  ] as const) {
    await harness.runtime.runPromise(
      syncClerkEvent({
        _tag: "OrganizationUpserted",
        organization: { id, name, slug: id },
        version: new Date(1),
      }),
    );
  }
});

const VIEWER = /* GraphQL */ `
  query {
    viewer {
      authMethod
      userId
      orgId
      orgRole
      permissions
    }
  }
`;
const ORGANIZATION = /* GraphQL */ `
  query {
    organization {
      id
      name
      plan
    }
  }
`;
const CREATE = /* GraphQL */ `
  mutation Create($input: CreateApiKeyInput!) {
    createApiKey(input: $input) {
      secret
      environment
      apiKey {
        id
        name
        prefix
        lastFour
        masked
        scopes
        createdBy
        expiresAt
      }
    }
  }
`;
const LIST = /* GraphQL */ `
  query {
    apiKeys {
      id
      masked
      revokedAt
    }
  }
`;
const REVOKE = /* GraphQL */ `
  mutation Revoke($id: ID!) {
    revokeApiKey(id: $id) {
      id
      revokedAt
    }
  }
`;

const codes = (result: { errors?: ReadonlyArray<{ extensions: Record<string, unknown> }> }) =>
  result.errors?.map((error) => error.extensions["code"]) ?? [];

const createKey = async (
  caller: AuthContext,
  input: Record<string, unknown> = { name: "ERP sync", scopes: ["ORG_READ"] },
) => {
  const result = await harness.execute(caller, CREATE, { input });
  const payload = (
    result.data as { createApiKey?: { secret: string; apiKey: { id: string } } } | null
  )?.createApiKey;
  return { result, payload };
};

/** Authenticate a raw request the way the GraphQL route does. */
const authenticate = (headers: Record<string, string>) =>
  createGraphQLContext({
    runtime: harness.runtime,
    request: new Request("http://localhost/api/graphql", { headers }),
  }).then((context) => context.auth);

describe("viewer and organization", () => {
  it("reports what the server verified for each kind of caller", async () => {
    expect((await harness.execute(anonymousCaller, VIEWER)).data).toEqual({
      viewer: {
        authMethod: "anonymous",
        userId: null,
        orgId: null,
        orgRole: null,
        permissions: [],
      },
    });
    expect((await harness.execute(asUser("user_mo"), VIEWER)).data).toMatchObject({
      viewer: { authMethod: "session", orgId: null, permissions: [] },
    });
    expect((await harness.execute(admin, VIEWER)).data).toMatchObject({
      viewer: { orgId: ACME, orgRole: "admin" },
    });
  });

  it("org scope: UNAUTHENTICATED signed out, FORBIDDEN without an active org", async () => {
    expect(codes(await harness.execute(anonymousCaller, ORGANIZATION))).toEqual([
      "UNAUTHENTICATED",
    ]);
    expect(codes(await harness.execute(asUser("user_mo"), ORGANIZATION))).toEqual(["FORBIDDEN"]);
    expect((await harness.execute(member, ORGANIZATION)).data).toEqual({
      organization: { id: ACME, name: "Acme", plan: "free" },
    });
    expect((await harness.execute(globexAdmin, ORGANIZATION)).data).toEqual({
      organization: { id: GLOBEX, name: "Globex", plan: "free" },
    });
  });

  it("keeps habits user-scoped whichever organization is active", async () => {
    const create = /* GraphQL */ `
      mutation {
        createHabit(input: { name: "Read", color: lime, repeatDays: [1] }) {
          userId
        }
      }
    `;
    const habits = /* GraphQL */ `
      query {
        habits {
          userId
        }
      }
    `;
    await harness.execute(asUser("user_mo"), create);
    expect((await harness.execute(member, habits)).data).toEqual({
      habits: [{ userId: "user_mo" }],
    });
    expect((await harness.execute(admin, habits)).data).toEqual({ habits: [] });
  });
});

describe("API keys", () => {
  it("shows the secret once, stores only its hash, and lists it masked", async () => {
    const { result, payload } = await createKey(admin, {
      name: "ERP sync",
      scopes: ["ORG_READ", "BILLING_MANAGE"],
      expiresInDays: 30,
    });
    expect(result.errors).toBeUndefined();
    const secret = payload?.secret ?? "";
    expect(secret).toMatch(/^mso_live_[A-Za-z0-9_-]{43}$/);
    expect(result.data).toMatchObject({
      createApiKey: {
        environment: "live",
        apiKey: {
          name: "ERP sync",
          prefix: "mso_live_",
          lastFour: secret.slice(-4),
          masked: `mso_live_…${secret.slice(-4)}`,
          scopes: ["ORG_READ", "BILLING_MANAGE"],
          createdBy: "user_ada",
        },
      },
    });

    const dump = await harness.database.pg.query("select * from api_keys");
    expect(JSON.stringify(dump.rows)).not.toContain(secret.slice("mso_live_".length));

    const listed = await harness.execute(admin, LIST);
    expect(JSON.stringify(listed.data)).not.toContain(secret);
    expect(listed.data).toMatchObject({ apiKeys: [{ masked: `mso_live_…${secret.slice(-4)}` }] });
  });

  it("is managed only by owners and admins of the active organization", async () => {
    expect((await createKey(owner)).payload).toBeDefined();
    expect(codes((await createKey(member)).result)).toEqual(["FORBIDDEN"]);
    expect(codes((await createKey(asUser("user_mo"))).result)).toEqual(["FORBIDDEN"]);
    expect(codes((await createKey(anonymousCaller)).result)).toEqual(["UNAUTHENTICATED"]);
    expect(codes(await harness.execute(member, LIST))).toEqual(["FORBIDDEN"]);
  });

  it("refuses scopes the creator cannot delegate, and bad input", async () => {
    for (const input of [
      { name: "x", scopes: ["API_KEYS_MANAGE"] },
      { name: "x", scopes: ["ORG_DELETE"] },
      { name: "x", scopes: [] },
      { name: "   ", scopes: ["ORG_READ"] },
      { name: "x", scopes: ["ORG_READ"], expiresInDays: 0 },
      { name: "x", scopes: ["ORG_READ"], expiresInDays: 366 },
    ]) {
      expect(codes((await createKey(owner, input)).result)).toEqual(["BAD_USER_INPUT"]);
    }
    expect(await harness.database.orm.select().from(apiKeys)).toEqual([]);
  });

  it("authenticates as its organization, with only its scopes", async () => {
    const { payload } = await createKey(admin, { name: "ERP", scopes: ["ORG_READ"] });
    const secret = payload?.secret ?? "";
    const variants: ReadonlyArray<Record<string, string>> = [
      { "x-api-key": secret },
      { authorization: `Bearer ${secret}` },
    ];
    for (const headers of variants) {
      const key = await authenticate(headers);
      expect(key).toMatchObject({ authMethod: "api_key", userId: null, orgId: ACME, plan: "free" });
      expect((await harness.execute(key, VIEWER)).data).toMatchObject({
        viewer: { authMethod: "api_key", orgId: ACME, permissions: ["ORG_READ"] },
      });
      expect((await harness.execute(key, ORGANIZATION)).data).toMatchObject({
        organization: { id: ACME },
      });
      // A key is not a user: user-owned data and key management stay closed.
      expect(codes(await harness.execute(key, "{ habits { id } }"))).toEqual(["FORBIDDEN"]);
      expect(codes(await harness.execute(key, LIST))).toEqual(["FORBIDDEN"]);
    }
  });

  it("is isolated per organization", async () => {
    const { payload } = await createKey(admin);
    const id = payload?.apiKey.id ?? "";
    expect((await harness.execute(globexAdmin, LIST)).data).toEqual({ apiKeys: [] });
    expect((await harness.execute(globexAdmin, REVOKE, { id })).data).toEqual({
      revokeApiKey: null,
    });
    expect((await authenticate({ "x-api-key": payload?.secret ?? "" })).orgId).toBe(ACME);
  });

  it("stops working once revoked, and revoking twice keeps the first time", async () => {
    const { payload } = await createKey(admin);
    const id = payload?.apiKey.id ?? "";
    const first = await harness.execute(admin, REVOKE, { id });
    const again = await harness.execute(owner, REVOKE, { id });
    expect(again.data).toEqual(first.data);
    expect((await authenticate({ "x-api-key": payload?.secret ?? "" })).authMethod).toBe(
      "anonymous",
    );
    expect(codes(await harness.execute(admin, REVOKE, { id: "not-a-uuid" }))).toEqual([
      "BAD_USER_INPUT",
    ]);
  });

  it("stops working when its organization is deleted in Clerk", async () => {
    const { payload } = await createKey(admin);
    await harness.runtime.runPromise(
      syncClerkEvent({ _tag: "OrganizationDeleted", organizationId: ACME, version: new Date(10) }),
    );
    expect((await authenticate({ "x-api-key": payload?.secret ?? "" })).authMethod).toBe(
      "anonymous",
    );
  });

  it("cannot be created before the organization has synced", async () => {
    const unsynced = asMember("user_x", "org_unsynced", "owner");
    expect(codes((await createKey(unsynced)).result)).toEqual(["NOT_FOUND"]);
  });

  it("caps active keys per organization, including under concurrent creation", async () => {
    const results = await Promise.all(Array.from({ length: 30 }, () => createKey(admin)));
    const created = results.filter((r) => r.payload !== undefined).length;
    expect(created).toBe(25);
    expect(results.filter((r) => codes(r.result)[0] === "TOO_MANY_REQUESTS")).toHaveLength(5);
  });

  it("rejects malformed and injected keys as anonymous", async () => {
    for (const value of [
      "mso_live_' OR '1'='1",
      "mso_live_x; drop table api_keys",
      "{ __schema { types { name } } }",
      "Bearer",
    ]) {
      expect((await authenticate({ "x-api-key": value })).authMethod).toBe("anonymous");
    }
    expect(await harness.database.orm.select().from(apiKeys)).toEqual([]);
  });
});

describe("the runtime's authenticator", () => {
  it("is the one GraphQL requests go through", async () => {
    const auth = await harness.runtime.runPromise(
      Effect.flatMap(Authenticator, (a) => a.authenticate(new Request("http://localhost/"))),
    );
    expect(auth.authMethod).toBe("anonymous");
    const result = await graphql({
      schema,
      source: VIEWER,
      contextValue: await createGraphQLContext({ runtime: harness.runtime }),
    });
    expect(result.data).toMatchObject({ viewer: { authMethod: "anonymous" } });
  });
});
