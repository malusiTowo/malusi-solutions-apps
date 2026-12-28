import { randomBytes } from "node:crypto";
import { Effect, Either, Exit } from "effect";
import { describe, expect, it } from "vitest";
import {
  type ClerkSyncEvent,
  clerkWebhookResponse,
  decodeClerkEvent,
  isFreshSvixTimestamp,
  MAX_WEBHOOK_BODY_BYTES,
  receiveClerkWebhook,
  verifyClerkWebhook,
  verifySvixSignature,
} from "./webhook";
import { svixSign, TEST_WEBHOOK_SECRET } from "./testing/svix";

const SECRET = TEST_WEBHOOK_SECRET;

const post = (body: string, headers: Record<string, string>) =>
  new Request("http://localhost/api/webhooks/clerk", { method: "POST", body, headers });

const userCreated = JSON.stringify({
  type: "user.created",
  object: "event",
  data: {
    id: "user_123",
    first_name: "Zoë",
    last_name: "Ndlovu",
    email_addresses: [{ email_address: "zoe@example.com" }],
    updated_at: 1_700_000_000_000,
  },
});

describe("Svix verification", () => {
  it("accepts a correct signature and rejects a tampered body", () => {
    const headers = svixSign(userCreated);
    const svix = {
      id: headers["svix-id"],
      timestamp: headers["svix-timestamp"],
      signature: headers["svix-signature"],
    };
    expect(verifySvixSignature({ rawBody: userCreated, headers: svix, secret: SECRET })).toBe(true);
    expect(verifySvixSignature({ rawBody: `${userCreated} `, headers: svix, secret: SECRET })).toBe(
      false,
    );
    expect(
      verifySvixSignature({
        rawBody: userCreated,
        headers: { ...svix, id: "msg_other" },
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("accepts any one of several signatures during a rotation, and only v1", () => {
    const headers = svixSign(userCreated);
    const genuine = headers["svix-signature"];
    const svix = { id: headers["svix-id"], timestamp: headers["svix-timestamp"] };
    expect(
      verifySvixSignature({
        rawBody: userCreated,
        headers: { ...svix, signature: `v1,bm90IGl0 ${genuine}` },
        secret: SECRET,
      }),
    ).toBe(true);
    expect(
      verifySvixSignature({
        rawBody: userCreated,
        headers: { ...svix, signature: genuine.replace("v1,", "v2,") },
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("rejects another endpoint's secret and an empty secret", () => {
    const headers = svixSign(userCreated, {
      secret: `whsec_${randomBytes(24).toString("base64")}`,
    });
    const svix = {
      id: headers["svix-id"],
      timestamp: headers["svix-timestamp"],
      signature: headers["svix-signature"],
    };
    expect(verifySvixSignature({ rawBody: userCreated, headers: svix, secret: SECRET })).toBe(
      false,
    );
    expect(verifySvixSignature({ rawBody: userCreated, headers: svix, secret: "whsec_" })).toBe(
      false,
    );
  });

  it("enforces the replay window in both directions", () => {
    const now = new Date(1_700_000_000_000);
    expect(isFreshSvixTimestamp("1700000000", 300, now)).toBe(true);
    expect(isFreshSvixTimestamp("1699999600", 300, now)).toBe(false);
    expect(isFreshSvixTimestamp("1700000400", 300, now)).toBe(false);
    for (const bad of ["", "abc", "1e9", "-1", "1700000000.5", " 1700000000"]) {
      expect(isFreshSvixTimestamp(bad, 300, now)).toBe(false);
    }
  });

  it("checks headers, then signature, then freshness", () => {
    const stale = svixSign(userCreated, { at: Math.floor(Date.now() / 1000) - 3600 });
    const verify = (headers: Record<string, string>) =>
      verifyClerkWebhook({ rawBody: userCreated, headers: new Headers(headers), secret: SECRET });
    expect(verify({})).toMatchObject({ left: { reason: "missing_headers" } });
    expect(verify({ ...stale, "svix-signature": "v1,AAAA" })).toMatchObject({
      left: { reason: "invalid_signature" },
    });
    expect(verify(stale)).toMatchObject({ left: { reason: "stale" } });
    expect(Either.isRight(verify(svixSign(userCreated)))).toBe(true);
  });
});

describe("decoding", () => {
  const at = new Date(1_700_000_500_000);
  const decode = (payload: unknown) => decodeClerkEvent(JSON.stringify(payload), at);

  it("keeps only the display name from a user, never contact details", () => {
    const event = Either.getOrThrow(decodeClerkEvent(userCreated, at));
    expect(event).toEqual({
      _tag: "UserUpserted",
      user: { id: "user_123", displayName: "Zoë Ndlovu" },
      version: new Date(1_700_000_000_000),
    });
    expect(JSON.stringify(event)).not.toContain("zoe@example.com");
  });

  it("decodes organization and membership events with their versions", () => {
    expect(
      Either.getOrThrow(
        decode({
          type: "organization.updated",
          data: { id: "org_1", name: "Acme ☕ Ltd", slug: "acme", updated_at: 5 },
        }),
      ),
    ).toEqual({
      _tag: "OrganizationUpserted",
      organization: { id: "org_1", name: "Acme ☕ Ltd", slug: "acme" },
      version: new Date(5),
    });
    const membership = {
      id: "orgmem_1",
      role: "org:admin",
      organization: { id: "org_1" },
      public_user_data: { user_id: "user_1" },
      updated_at: 10,
    };
    expect(
      Either.getOrThrow(decode({ type: "organizationMembership.created", data: membership })),
    ).toMatchObject({
      _tag: "MembershipUpserted",
      membership: { id: "orgmem_1", organizationId: "org_1", userId: "user_1", role: "org:admin" },
      version: new Date(10),
    });
  });

  it("versions deletions by the event time, and always above the row's last update", () => {
    expect(
      Either.getOrThrow(
        decode({
          type: "organization.deleted",
          data: { id: "org_1", deleted: true },
          timestamp: 99,
        }),
      ),
    ).toEqual({ _tag: "OrganizationDeleted", organizationId: "org_1", version: new Date(99) });
    expect(
      Either.getOrThrow(decode({ type: "user.deleted", data: { id: "user_1", deleted: true } })),
    ).toEqual({
      _tag: "UserDeleted",
      userId: "user_1",
      version: at,
    });
    const deleted = Either.getOrThrow(
      decode({
        type: "organizationMembership.deleted",
        timestamp: 10,
        data: {
          id: "orgmem_1",
          role: "org:member",
          organization: { id: "org_1" },
          public_user_data: { user_id: "user_1" },
          updated_at: 10,
        },
      }),
    ) as Extract<ClerkSyncEvent, { _tag: "MembershipDeleted" }>;
    expect(deleted.version.getTime()).toBe(11);
  });

  it("treats invalid JSON and unmodelled shapes as ignorable", () => {
    expect(decodeClerkEvent("{nope", at)).toMatchObject({ left: { reason: "invalid_json" } });
    for (const payload of [
      { type: "session.created", data: { id: "sess_1" } },
      { type: "user.created", data: { id: "user 1; drop table users", updated_at: 1 } },
      { type: "user.created", data: { id: "", updated_at: 1 } },
      { type: "user.created", data: { id: "user_1" } },
      { type: "organization.created", data: { id: "org_1", name: 5, updated_at: 1 } },
      { type: "user.deleted", data: { deleted: true } },
      null,
      [],
      "user.created",
    ]) {
      expect(decode(payload)).toMatchObject({ left: { reason: "unknown_event" } });
    }
  });
});

describe("receiveClerkWebhook", () => {
  const handled: Array<ClerkSyncEvent> = [];
  const ok = (event: ClerkSyncEvent) => {
    handled.push(event);
    return Effect.runPromiseExit(Effect.void);
  };
  const status = async (
    request: Request,
    handle: (event: ClerkSyncEvent) => Promise<Exit.Exit<unknown, unknown>> = ok,
    options: { readonly secret: string | undefined } = { secret: SECRET },
  ) =>
    clerkWebhookResponse(await receiveClerkWebhook(request, { secret: options.secret, handle }))
      .status;

  it("answers 501 when unconfigured and 400 without signature headers", async () => {
    expect(await status(post(userCreated, svixSign(userCreated)), ok, { secret: undefined })).toBe(
      501,
    );
    expect(await status(post(userCreated, svixSign(userCreated)), ok, { secret: "   " })).toBe(501);
    expect(await status(post(userCreated, {}))).toBe(400);
    const { "svix-signature": _omit, ...partial } = svixSign(userCreated);
    expect(await status(post(userCreated, partial))).toBe(400);
  });

  it("answers 401 for a bad or stale signature and runs nothing", async () => {
    handled.length = 0;
    expect(
      await status(post(userCreated, { ...svixSign(userCreated), "svix-signature": "v1,AAAA" })),
    ).toBe(401);
    expect(
      await status(
        post(userCreated, svixSign(userCreated, { at: Math.floor(Date.now() / 1000) - 3600 })),
      ),
    ).toBe(401);
    expect(handled).toEqual([]);
  });

  it("answers 413 for an oversized body", async () => {
    const body = JSON.stringify({ type: "user.created", pad: "x".repeat(MAX_WEBHOOK_BODY_BYTES) });
    expect(await status(post(body, svixSign(body)))).toBe(413);
  });

  it("acknowledges unknown events with 200 ignored", async () => {
    const body = JSON.stringify({ type: "email.created", data: {} });
    const response = clerkWebhookResponse(
      await receiveClerkWebhook(post(body, svixSign(body)), { secret: SECRET, handle: ok }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, ignored: true });
  });

  it("processes a valid event, and answers 500 only when the handler fails", async () => {
    handled.length = 0;
    expect(await status(post(userCreated, svixSign(userCreated)))).toBe(200);
    expect(handled).toHaveLength(1);
    const failing = () => Effect.runPromiseExit(Effect.fail("db down"));
    expect(await status(post(userCreated, svixSign(userCreated)), failing)).toBe(500);
    const throwing = () => Promise.reject(new Error("boom"));
    expect(await status(post(userCreated, svixSign(userCreated)), throwing)).toBe(500);
    const outcome = await receiveClerkWebhook(post(userCreated, svixSign(userCreated)), {
      secret: SECRET,
      handle: () => Effect.runPromiseExit(Effect.die("x")),
    });
    expect(outcome._tag).toBe("Failed");
  });
});
