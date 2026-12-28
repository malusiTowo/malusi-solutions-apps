import { createActor, fromPromise, waitFor } from "xstate";
import { describe, expect, it } from "vitest";
import { type ApiKeyCreated, type ApiKeyDraft, apiKeyFlowMachine } from "./api-key";
import { FlowError, GENERIC_FLOW_ERROR } from "./errors";
import { organizationMachine } from "./organization";
import { type FirstFactor, signInMachine, type SignInStep } from "./sign-in";
import { signUpMachine } from "./sign-up";

const settle = <T extends { getSnapshot: () => { value: unknown } }>(actor: T, value: string) =>
  waitFor(actor as never, (snapshot: { value: unknown }) => snapshot.value === value, {
    timeout: 1000,
  });

describe("sign-in", () => {
  const machine = (
    overrides: Partial<Parameters<typeof signInMachine.provide>[0]["actors"]> = {},
  ) =>
    signInMachine.provide({
      actors: {
        start: fromPromise<FirstFactor, { identifier: string }>(async () => "password"),
        attemptPassword: fromPromise<SignInStep, { password: string }>(async ({ input }) => {
          if (input.password !== "correct horse") throw new FlowError("Password is incorrect.");
          return "complete";
        }),
        sendEmailCode: fromPromise<void, void>(async () => undefined),
        attemptEmailCode: fromPromise<SignInStep, { code: string }>(async () => "complete"),
        activate: fromPromise<void, void>(async () => undefined),
        ...overrides,
      },
    });

  it("goes identifier → password → signed in", async () => {
    const actor = createActor(machine()).start();
    actor.send({ type: "SUBMIT_IDENTIFIER", identifier: "  zoe@example.com " });
    await settle(actor, "password");
    expect(actor.getSnapshot().context.identifier).toBe("zoe@example.com");
    actor.send({ type: "SUBMIT_PASSWORD", password: "correct horse" });
    await settle(actor, "signedIn");
    expect(actor.getSnapshot().status).toBe("done");
  });

  it("shows the provider's message for a wrong password and stays on the step", async () => {
    const actor = createActor(machine()).start();
    actor.send({ type: "SUBMIT_IDENTIFIER", identifier: "zoe@example.com" });
    await settle(actor, "password");
    actor.send({ type: "SUBMIT_PASSWORD", password: "nope" });
    await waitFor(actor, (s) => s.value === "password" && s.context.error !== null);
    expect(actor.getSnapshot().context.error).toBe("Password is incorrect.");
  });

  it("never shows an unexpected error's message", async () => {
    const actor = createActor(
      machine({
        start: fromPromise<FirstFactor, { identifier: string }>(async () => {
          throw new Error("ECONNREFUSED 10.0.0.1:443 secret=sk_live_x");
        }),
      }),
    ).start();
    actor.send({ type: "SUBMIT_IDENTIFIER", identifier: "zoe@example.com" });
    await waitFor(actor, (s) => s.value === "identifier" && s.context.error !== null);
    expect(actor.getSnapshot().context.error).toBe(GENERIC_FLOW_ERROR);
  });

  it("uses an emailed code, and ignores blank or malformed input", async () => {
    const actor = createActor(
      machine({
        start: fromPromise<FirstFactor, { identifier: string }>(async () => "email_code"),
      }),
    ).start();
    actor.send({ type: "SUBMIT_IDENTIFIER", identifier: "   " });
    expect(actor.getSnapshot().value).toBe("identifier");
    actor.send({ type: "SUBMIT_IDENTIFIER", identifier: "zoe@example.com" });
    await settle(actor, "code");
    actor.send({ type: "SUBMIT_CODE", code: "12ab" });
    expect(actor.getSnapshot().value).toBe("code");
    actor.send({ type: "SUBMIT_CODE", code: " 123456 " });
    await settle(actor, "signedIn");
  });

  it("stops at a second factor instead of activating", async () => {
    const actor = createActor(
      machine({
        attemptPassword: fromPromise<SignInStep, { password: string }>(async () => "second_factor"),
      }),
    ).start();
    actor.send({ type: "SUBMIT_IDENTIFIER", identifier: "zoe@example.com" });
    await settle(actor, "password");
    actor.send({ type: "SUBMIT_PASSWORD", password: "x" });
    await settle(actor, "secondFactor");
  });
});

describe("sign-up", () => {
  it("validates details, verifies the code and activates", async () => {
    let created: unknown;
    const actor = createActor(
      signUpMachine.provide({
        actors: {
          create: fromPromise<void, { emailAddress: string; password: string }>(
            async ({ input }) => {
              created = input;
            },
          ),
          resendCode: fromPromise<void, void>(async () => undefined),
          verify: fromPromise<void, { code: string }>(async ({ input }) => {
            if (input.code !== "424242") throw new FlowError("Incorrect code.");
          }),
          activate: fromPromise<void, void>(async () => undefined),
        },
      }),
    ).start();
    actor.send({ type: "SUBMIT_DETAILS", emailAddress: "not-an-email", password: "longenough" });
    expect(actor.getSnapshot().value).toBe("details");
    expect(actor.getSnapshot().context.error).not.toBeNull();
    actor.send({ type: "SUBMIT_DETAILS", emailAddress: "zoe@example.com", password: "short" });
    expect(actor.getSnapshot().value).toBe("details");
    actor.send({
      type: "SUBMIT_DETAILS",
      emailAddress: " zoe@example.com ",
      password: "longenough",
    });
    await settle(actor, "verifying");
    expect(created).toEqual({ emailAddress: "zoe@example.com", password: "longenough" });
    actor.send({ type: "SUBMIT_CODE", code: "111111" });
    await waitFor(actor, (s) => s.value === "verifying" && s.context.error === "Incorrect code.");
    actor.send({ type: "SUBMIT_CODE", code: "424242" });
    await settle(actor, "signedUp");
  });
});

describe("organizations", () => {
  const machine = () =>
    organizationMachine.provide({
      actors: {
        select: fromPromise<string | null, { orgId: string | null }>(
          async ({ input }) => input.orgId,
        ),
        create: fromPromise<string, { name: string }>(async () => "org_new"),
        accept: fromPromise<string, { invitationId: string }>(async ({ input }) => {
          if (input.invitationId === "expired")
            throw new FlowError("That invitation is no longer valid.");
          return "org_invited";
        }),
      },
    });

  it("selects, switches back to personal, creates and accepts", async () => {
    const actor = createActor(machine(), { input: { activeOrgId: null } }).start();
    actor.send({ type: "SELECT", orgId: "org_a" });
    await waitFor(actor, (s) => s.value === "idle" && s.context.activeOrgId === "org_a");
    actor.send({ type: "SELECT", orgId: null });
    await waitFor(actor, (s) => s.value === "idle" && s.context.activeOrgId === null);
    actor.send({ type: "CREATE", name: "  Acme  " });
    await waitFor(actor, (s) => s.value === "idle" && s.context.activeOrgId === "org_new");
    actor.send({ type: "ACCEPT_INVITATION", invitationId: "inv_1" });
    await waitFor(actor, (s) => s.value === "idle" && s.context.activeOrgId === "org_invited");
  });

  it("ignores a second operation while one is in flight", async () => {
    let calls = 0;
    const actor = createActor(
      organizationMachine.provide({
        actors: {
          select: fromPromise<string | null, { orgId: string | null }>(async ({ input }) => {
            calls += 1;
            await new Promise((resolve) => setTimeout(resolve, 10));
            return input.orgId;
          }),
        },
      }),
      { input: { activeOrgId: null } },
    ).start();
    actor.send({ type: "SELECT", orgId: "org_a" });
    actor.send({ type: "SELECT", orgId: "org_b" });
    actor.send({ type: "CREATE", name: "Other" });
    await waitFor(actor, (s) => s.value === "idle" && s.context.activeOrgId === "org_a");
    expect(calls).toBe(1);
  });

  it("refuses an empty or overlong name and surfaces a failed invitation", async () => {
    const actor = createActor(machine(), { input: { activeOrgId: "org_a" } }).start();
    actor.send({ type: "CREATE", name: "   " });
    expect(actor.getSnapshot().context.error).toBe("Enter an organization name.");
    actor.send({ type: "CREATE", name: "x".repeat(101) });
    expect(actor.getSnapshot().value).toBe("idle");
    actor.send({ type: "ACCEPT_INVITATION", invitationId: "expired" });
    await waitFor(actor, (s) => s.value === "idle" && s.context.error !== null);
    expect(actor.getSnapshot().context.activeOrgId).toBe("org_a");
  });

  it("follows the provider when another tab switches", () => {
    const actor = createActor(machine(), { input: { activeOrgId: "org_a" } }).start();
    actor.send({ type: "SYNC", activeOrgId: "org_b" });
    expect(actor.getSnapshot().context.activeOrgId).toBe("org_b");
  });
});

describe("API key reveal", () => {
  it("shows the secret once and forgets it on acknowledge", async () => {
    const actor = createActor(
      apiKeyFlowMachine.provide({
        actors: {
          create: fromPromise<ApiKeyCreated, ApiKeyDraft>(async () => ({
            id: "key_1",
            secret: "mso_live_secret",
          })),
        },
      }),
    ).start();
    actor.send({ type: "SUBMIT", name: "", scopes: ["org:read"], expiresInDays: null });
    expect(actor.getSnapshot().value).toBe("editing");
    actor.send({ type: "SUBMIT", name: "ERP", scopes: [], expiresInDays: null });
    expect(actor.getSnapshot().value).toBe("editing");
    actor.send({ type: "SUBMIT", name: "ERP", scopes: ["org:read"], expiresInDays: 30 });
    await settle(actor, "revealed");
    expect(actor.getSnapshot().context.secret).toBe("mso_live_secret");
    actor.send({ type: "ACKNOWLEDGE" });
    expect(actor.getSnapshot().value).toBe("editing");
    expect(actor.getSnapshot().context.secret).toBeNull();
    expect(JSON.stringify(actor.getPersistedSnapshot())).not.toContain("mso_live_secret");
  });
});
