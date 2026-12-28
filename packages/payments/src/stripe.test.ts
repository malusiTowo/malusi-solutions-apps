import { createHmac } from "node:crypto";
import { Either } from "effect";
import { describe, expect, it } from "vitest";
import { parseStripeSignature, Stripe, verifyStripeWebhook } from "./stripe";

const secret = "whsec_unit";
const now = new Date("2026-12-28T12:00:00Z");
const t = Math.floor(now.getTime() / 1000);
const payload = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid" });

const sign = (body: string, at: number, key = secret) =>
  createHmac("sha256", key).update(`${at}.${body}`).digest("hex");

const verify = (signature: string, body = payload) =>
  verifyStripeWebhook({ payload: body, signature, secret, now });

describe("parseStripeSignature", () => {
  it("parses one t and every v1, ignoring other schemes", () => {
    const header = parseStripeSignature(`t=${t},v1=${"a".repeat(64)},v0=xyz,v1=${"B".repeat(64)}`);
    expect(header?.timestamp).toBe(t);
    expect(header?.signatures.map((sig) => sig.toString("hex"))).toEqual([
      "a".repeat(64),
      "b".repeat(64),
    ]);
  });

  it("refuses duplicate, missing or non-numeric t, and empty or malformed v1", () => {
    const v1 = `v1=${"a".repeat(64)}`;
    for (const header of [
      `t=${t},t=${t},${v1}`,
      v1,
      `t=,${v1}`,
      `t=12abc,${v1}`,
      `t=-5,${v1}`,
      `t=1e9,${v1}`,
      `t=${t}`,
      `t=${t},v1=`,
      `t=${t},v1=${"a".repeat(63)}`,
      `t=${t},v1=${"a".repeat(65)}`,
      `t=${t},v1=${"g".repeat(64)}`,
      `t=${t},${v1},v1=`,
      `t=${t},,${v1}`,
      `t=${t},${v1},`,
      `t=${t},garbage,${v1}`,
      `t=${t},=x,${v1}`,
      `T=${t},${v1}`,
      "",
      Array.from({ length: 40 }, () => v1).join(","),
    ]) {
      expect(parseStripeSignature(header)).toBeNull();
    }
  });
});

describe("verifyStripeWebhook", () => {
  it("verifies a real Stripe header and parses the body", () => {
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp: t });
    expect(verify(signature)).toEqual(Either.right({ timestamp: t, json: JSON.parse(payload) }));
  });

  it("refuses a duplicate t= smuggling a 30-day-old signature past the freshness check", () => {
    const old = t - 30 * 86400;
    const v1 = `v1=${sign(payload, old)}`;
    expect(verify(`t=${t},t=${old},${v1}`)).toEqual(Either.left("invalid_signature"));
    expect(verify(`t=${old},t=${t},${v1}`)).toEqual(Either.left("invalid_signature"));
    expect(verify(`t=${old},${v1}`)).toEqual(Either.left("stale"));
  });

  it("refuses an empty v1 instead of treating the SDK's crash as verified", () => {
    expect(verify(`t=${t},v1=`)).toEqual(Either.left("invalid_signature"));
    expect(verify(`t=${t},v1=`, "not json")).toEqual(Either.left("invalid_signature"));
  });

  it("refuses a wrong key, a tampered body, and a non-JSON body with a bad signature", () => {
    expect(verify(`t=${t},v1=${sign(payload, t, "whsec_other")}`)).toEqual(
      Either.left("invalid_signature"),
    );
    expect(verify(`t=${t},v1=${sign(payload, t)}`, `${payload} `)).toEqual(
      Either.left("invalid_signature"),
    );
    expect(verify(`t=${t},v1=${"0".repeat(64)}`, "{not json")).toEqual(
      Either.left("invalid_signature"),
    );
    expect(
      verifyStripeWebhook({
        payload,
        signature: `t=${t},v1=${sign(payload, t, "")}`,
        secret: "",
        now,
      }),
    ).toEqual(Either.left("invalid_signature"));
  });

  it("accepts any one matching v1 during a rotation", () => {
    expect(Either.isRight(verify(`t=${t},v1=${"0".repeat(64)},v1=${sign(payload, t)}`))).toBe(true);
  });

  it("is stale outside the tolerance in both directions, and fresh at its edge", () => {
    expect(verify(`t=${t - 301},v1=${sign(payload, t - 301)}`)).toEqual(Either.left("stale"));
    expect(verify(`t=${t + 301},v1=${sign(payload, t + 301)}`)).toEqual(Either.left("stale"));
    expect(Either.isRight(verify(`t=${t - 300},v1=${sign(payload, t - 300)}`))).toBe(true);
    expect(Either.isRight(verify(`t=${t + 300},v1=${sign(payload, t + 300)}`))).toBe(true);
  });

  it("separates parsing from verification: signed non-JSON verifies with no json", () => {
    expect(verify(`t=${t},v1=${sign("{not json", t)}`, "{not json")).toEqual(
      Either.right({ timestamp: t, json: undefined }),
    );
    expect(verify(`t=${t},v1=${sign("", t)}`, "")).toEqual(
      Either.right({ timestamp: t, json: undefined }),
    );
  });
});
