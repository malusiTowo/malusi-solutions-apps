import { createSign, generateKeyPairSync, type KeyObject } from "node:crypto";
import { Effect, Logger, Metric, Option } from "effect";
import { describe, expect, it } from "vitest";
import { makeAuthenticator } from "./authenticator";
import { makeAuthConfig } from "./config";
import { anonymous } from "./context";
import { clerkClientCount } from "./session";

/**
 * Real Clerk verification, networkless: tokens are RS256 JWTs signed with a key
 * generated here, and the authenticator is given its public half as
 * `CLERK_JWT_KEY`. Nothing is mocked between the header and the `AuthContext`.
 */

process.env["CLERK_TELEMETRY_DISABLED"] = "1";

const instance = () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return { privateKey, pem: publicKey.export({ type: "spki", format: "pem" }).toString() };
};

const ours = instance();
const theirs = instance();

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

const sign = (claims: object, key: KeyObject = ours.privateKey, header: object = {}) => {
  const head = b64url({ alg: "RS256", typ: "JWT", kid: "ins_test", ...header });
  const body = b64url(claims);
  const signature = createSign("RSA-SHA256")
    .update(`${head}.${body}`)
    .sign(key)
    .toString("base64url");
  return `${head}.${body}.${signature}`;
};

const now = () => Math.floor(Date.now() / 1000);
const APP = "http://localhost:3000";

const claims = (extra: object = {}) => ({
  sub: "user_alice",
  sid: "sess_alice",
  iss: "https://example.clerk.accounts.dev",
  azp: APP,
  iat: now() - 5,
  nbf: now() - 5,
  exp: now() + 60,
  ...extra,
});

const config = makeAuthConfig({
  secretKey: "sk_test_authenticator",
  publishableKey: `pk_test_${Buffer.from("example.clerk.accounts.dev$").toString("base64")}`,
  jwtKey: ours.pem,
  authorizedParties: [APP],
});

const authenticator = makeAuthenticator(config, Option.none());

const bearer = (token: string, headers: Record<string, string> = {}) =>
  new Request(`${APP}/api/graphql`, { headers: { authorization: `Bearer ${token}`, ...headers } });

const run = (request: Request) => Effect.runPromise(authenticator.authenticate(request));

/** Failures recorded for `method`, optionally only those with `reason`. */
const failures = (method: string, reason?: string): number =>
  Effect.runSync(Metric.snapshot)
    .filter((pair) => {
      const tags = [...pair.metricKey.tags].map((tag) => `${tag.key}=${tag.value}`);
      return (
        pair.metricKey.name === "auth_verification_failures" &&
        tags.includes(`method=${method}`) &&
        (reason === undefined || tags.includes(`reason=${reason}`))
      );
    })
    .reduce((sum, pair) => {
      const state: unknown = pair.metricState;
      return (
        sum +
        (typeof state === "object" && state !== null && "count" in state ? Number(state.count) : 0)
      );
    }, 0);

describe("session authentication", () => {
  it("yields the active organization, its role and permissions", async () => {
    const auth = await run(
      bearer(
        sign(
          claims({
            org_id: "org_acme",
            org_role: "org:admin",
            org_permissions: ["org:billing:manage", "org:unknown:thing"],
          }),
        ),
      ),
    );
    expect(auth).toMatchObject({
      authMethod: "session",
      userId: "user_alice",
      sessionId: "sess_alice",
      orgId: "org_acme",
      orgRole: "admin",
    });
    expect(auth.orgPermissions).toContain("billing:manage");
    expect(auth.orgPermissions).toContain("api_keys:manage");
    expect(auth.orgPermissions).not.toContain("org:delete");
  });

  it("yields orgId null for a session with no active organization", async () => {
    const auth = await run(bearer(sign(claims())));
    expect(auth).toMatchObject({ authMethod: "session", userId: "user_alice", orgId: null });
    expect(auth.orgRole).toBeNull();
    expect(auth.orgPermissions).toEqual([]);
  });

  it("reads session token v2 organization claims", async () => {
    const auth = await run(
      bearer(sign(claims({ v: 2, o: { id: "org_v2", rol: "member", slg: "v2" } }))),
    );
    expect(auth).toMatchObject({ orgId: "org_v2", orgRole: "member" });
    expect(auth.orgPermissions).toEqual(["org:read", "members:read"]);
  });

  it("grants nothing for an unrecognised role beyond recognised permission claims", async () => {
    const auth = await run(
      bearer(sign(claims({ org_id: "org_acme", org_role: "org:superuser", org_permissions: [] }))),
    );
    expect(auth).toMatchObject({ orgId: "org_acme", orgRole: null, orgPermissions: [] });
  });

  it("carries an impersonating actor", async () => {
    const auth = await run(bearer(sign(claims({ act: { sub: "user_support" } }))));
    expect(auth.actor).toEqual({ sub: "user_support" });
  });

  it("reads the __session cookie as well as a bearer token", async () => {
    // A development instance also wants its dev-browser cookie; production does not.
    const auth = await run(
      new Request(`${APP}/account`, {
        headers: {
          cookie: `__session=${sign(claims())}; __client_uat=${now() - 30}; __clerk_db_jwt=dvb_test`,
        },
      }),
    );
    expect(auth.userId).toBe("user_alice");
  });

  it("reuses one Clerk client per configuration", async () => {
    const before = clerkClientCount();
    const again = makeAuthenticator(makeAuthConfig({ ...configInput }), Option.none());
    await Effect.runPromise(again.authenticate(bearer(sign(claims()))));
    await run(bearer(sign(claims())));
    expect(clerkClientCount()).toBe(before);
  });
});

const configInput = {
  secretKey: "sk_test_authenticator",
  publishableKey: `pk_test_${Buffer.from("example.clerk.accounts.dev$").toString("base64")}`,
  jwtKey: ours.pem,
  authorizedParties: [APP],
};

describe("rejected sessions are anonymous and observable", () => {
  const forged = (token: string) => run(bearer(token));

  const cases: ReadonlyArray<readonly [string, () => string]> = [
    [
      "alg none",
      () => {
        const head = b64url({ alg: "none", typ: "JWT" });
        return `${head}.${b64url(claims({ org_id: "org_acme", org_role: "org:owner" }))}.`;
      },
    ],
    [
      "wrong signature",
      () => {
        const [head, body] = sign(claims()).split(".");
        return `${head}.${body}.${Buffer.from("not a signature").toString("base64url")}`;
      },
    ],
    ["another instance's key", () => sign(claims(), theirs.privateKey)],
    [
      "tampered organization claim",
      () => {
        const [head, , signature] = sign(
          claims({ org_id: "org_acme", org_role: "org:member" }),
        ).split(".");
        const tampered = b64url(claims({ org_id: "org_acme", org_role: "org:owner" }));
        return `${head}.${tampered}.${signature}`;
      },
    ],
    ["expired", () => sign(claims({ iat: now() - 600, nbf: now() - 600, exp: now() - 300 }))],
    ["not yet valid", () => sign(claims({ nbf: now() + 600, exp: now() + 900 }))],
    ["foreign authorized party", () => sign(claims({ azp: "https://evil.example" }))],
    ["garbage", () => "not.a.jwt"],
  ];

  for (const [name, token] of cases) {
    it(`${name}`, async () => {
      expect(await forged(token())).toEqual(anonymous);
    });
  }

  it("counts failures by method and reason", async () => {
    const before = failures("session");
    await forged(sign(claims({ iat: now() - 600, nbf: now() - 600, exp: now() - 300 })));
    expect(failures("session")).toBe(before + 1);
  });

  it("logs the reason and never the token", async () => {
    const lines: Array<string> = [];
    const logger = Logger.make(({ message, annotations }) => {
      lines.push(JSON.stringify({ message, annotations: [...annotations] }));
    });
    const token = sign(claims({ exp: now() - 300, iat: now() - 600, nbf: now() - 600 }));
    const auth = await Effect.runPromise(
      authenticator
        .authenticate(bearer(token))
        .pipe(Effect.provide(Logger.replace(Logger.defaultLogger, logger))),
    );
    expect(auth).toEqual(anonymous);
    expect(lines.join("\n")).toContain("auth verification failed");
    expect(lines.join("\n")).not.toContain(token.split(".")[2]);
  });
});

describe("credential edge cases", () => {
  it("is anonymous, silently, with no credentials", async () => {
    const before = failures("header", "empty_bearer");
    expect(await run(new Request(`${APP}/api/graphql`))).toEqual(anonymous);
    expect(
      await run(new Request(`${APP}/api/graphql`, { headers: { authorization: "   " } })),
    ).toEqual(anonymous);
    expect(failures("header", "empty_bearer")).toBe(before);
  });

  it("is anonymous for Bearer with no token, and records it", async () => {
    const before = failures("header", "empty_bearer");
    expect(await run(new Request(`${APP}/x`, { headers: { authorization: "Bearer" } }))).toEqual(
      anonymous,
    );
    expect(failures("header", "empty_bearer")).toBe(before + 1);
  });

  it("refuses an API key header next to a session", async () => {
    const auth = await run(bearer(sign(claims()), { "x-api-key": "mso_live_x" }));
    expect(auth).toEqual(anonymous);
  });

  it("is anonymous for an API key when no key store is configured", async () => {
    expect(
      await run(new Request(`${APP}/x`, { headers: { "x-api-key": "mso_live_abc" } })),
    ).toEqual(anonymous);
  });

  it("is anonymous when Clerk is not configured", async () => {
    const unconfigured = makeAuthenticator(makeAuthConfig(), Option.none());
    expect(await Effect.runPromise(unconfigured.authenticate(bearer(sign(claims()))))).toEqual(
      anonymous,
    );
  });
});

describe("identity provider outage", () => {
  it("times out to anonymous instead of hanging or granting", async () => {
    const slow = makeAuthenticator(
      makeAuthConfig({ ...configInput, verifyTimeout: "20 millis" }),
      Option.none(),
      {
        verifySession: () => new Promise(() => undefined),
      },
    );
    const before = failures("session", "timeout");
    expect(await Effect.runPromise(slow.authenticate(bearer("x.y.z")))).toEqual(anonymous);
    expect(failures("session", "timeout")).toBe(before + 1);
  });

  it("treats a verifier crash as anonymous", async () => {
    const broken = makeAuthenticator(makeAuthConfig(configInput), Option.none(), {
      verifySession: () => Promise.reject(new Error("ECONNRESET")),
    });
    expect(await Effect.runPromise(broken.authenticate(bearer("x.y.z")))).toEqual(anonymous);
  });
});
