import { createHmac } from "node:crypto";
import { Either } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SmsStatuses, toSmsStatus } from "./types";
import {
  isFreshTimestamp,
  isInboundEvent,
  isOutboundEvent,
  OutboundEventNames,
  parseEvent,
  verifySignature,
} from "./webhook";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Adversarial coverage for the webhook boundary — the one surface here an attacker
 * reaches without credentials. `webhook.test.ts` pins the algorithm against a
 * hard-coded fixture; this file signs with an independent oracle, which is only
 * sound because that fixture already guards the oracle's construction.
 */

const sign = (secretBytes: Uint8Array, id: string, timestamp: string, rawBody: string) =>
  `v1,${createHmac("sha256", secretBytes).update(`${id}.${timestamp}.${rawBody}`, "utf8").digest("base64")}`;

const toSecret = (bytes: Uint8Array) => `whsec_${Buffer.from(bytes).toString("base64")}`;

const secretBytes = fc.uint8Array({ minLength: 1, maxLength: 64 });
// A real body arrives through `request.text()`, which never yields a lone
// surrogate; two such strings can encode to the same UTF-8 and would make
// "different body" a meaningless premise.
const body = fc.string({ unit: "grapheme", maxLength: 512 });
const headerValue = fc.string({ unit: "grapheme-ascii", minLength: 1, maxLength: 64 });

describe("verifySignature (fuzz)", () => {
  it("never throws on arbitrary input", async () => {
    await fc.assert(
      fc.property(
        fc.string({ unit: "binary" }),
        fc.record({
          id: fc.string({ unit: "binary" }),
          timestamp: fc.string({ unit: "binary" }),
          signature: fc.string({ unit: "binary" }),
        }),
        fc.string({ unit: "binary" }),
        (rawBody, headers, secret) => {
          expect(typeof verifySignature({ rawBody, headers, secret })).toBe("boolean");
        },
      ),
    );
  });

  it("accepts a genuine signature, with or without the whsec_ prefix", async () => {
    await fc.assert(
      fc.property(secretBytes, headerValue, headerValue, body, (key, id, timestamp, rawBody) => {
        const signature = sign(key, id, timestamp, rawBody);
        const headers = { id, timestamp, signature };
        expect(verifySignature({ rawBody, headers, secret: toSecret(key) })).toBe(true);
        expect(
          verifySignature({ rawBody, headers, secret: Buffer.from(key).toString("base64") }),
        ).toBe(true);
      }),
    );
  });

  it("rejects a signature replayed onto a different body, id, or timestamp", async () => {
    await fc.assert(
      fc.property(
        secretBytes,
        fc.tuple(headerValue, headerValue, body),
        fc.tuple(headerValue, headerValue, body),
        (key, original, forged) => {
          fc.pre(
            original[0] !== forged[0] || original[1] !== forged[1] || original[2] !== forged[2],
          );
          const signature = sign(key, ...original);
          const [id, timestamp, rawBody] = forged;
          // The signed string joins fields with "."; a shifted boundary is a real
          // collision, not a forgery, so only fail on a differing signed string.
          fc.pre(`${id}.${timestamp}.${rawBody}` !== original.join("."));
          expect(
            verifySignature({
              rawBody,
              headers: { id, timestamp, signature },
              secret: toSecret(key),
            }),
          ).toBe(false);
        },
      ),
    );
  });

  it("rejects a forged signature of the right shape", async () => {
    await fc.assert(
      fc.property(
        secretBytes,
        fc.uint8Array({ minLength: 32, maxLength: 32 }),
        headerValue,
        headerValue,
        body,
        (key, forgedDigest, id, timestamp, rawBody) => {
          const signature = `v1,${Buffer.from(forgedDigest).toString("base64")}`;
          fc.pre(signature !== sign(key, id, timestamp, rawBody));
          expect(
            verifySignature({
              rawBody,
              headers: { id, timestamp, signature },
              secret: toSecret(key),
            }),
          ).toBe(false);
        },
      ),
    );
  });

  it("accepts a rotation list wherever the genuine signature sits, and rejects one without it", async () => {
    const decoy = fc.base64String({ minLength: 4, maxLength: 64 }).map((s) => `v1,${s}`);
    await fc.assert(
      fc.property(
        secretBytes,
        headerValue,
        headerValue,
        body,
        fc.array(decoy, { maxLength: 8 }),
        fc.nat(),
        (key, id, timestamp, rawBody, decoys, at) => {
          const genuine = sign(key, id, timestamp, rawBody);
          const secret = toSecret(key);
          const without = decoys.filter((d) => d !== genuine);
          const withGenuine = [...without];
          withGenuine.splice(at % (without.length + 1), 0, genuine);

          const verify = (signature: string) =>
            verifySignature({ rawBody, headers: { id, timestamp, signature }, secret });
          expect(verify(withGenuine.join(" "))).toBe(true);
          if (without.length > 0) expect(verify(without.join(" "))).toBe(false);
        },
      ),
    );
  });
});

describe("isFreshTimestamp (fuzz)", () => {
  const nowSeconds = fc.integer({ min: 0, max: 4_000_000_000 });
  const tolerance = fc.integer({ min: 0, max: 86_400 });

  it("never throws, and rejects anything that is not a finite number", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.string({ unit: "binary" }),
          fc.constantFrom("NaN", "Infinity", "-Infinity", "1e400", "abc"),
        ),
        nowSeconds,
        (timestamp, now) => {
          const fresh = isFreshTimestamp(timestamp, 300, new Date(now * 1000));
          if (!Number.isFinite(Number(timestamp))) expect(fresh).toBe(false);
        },
      ),
    );
  });

  it("accepts exactly the timestamps inside the window, in both directions", async () => {
    await fc.assert(
      fc.property(
        nowSeconds,
        tolerance,
        fc.integer({ min: -200_000, max: 200_000 }),
        (now, tol, skew) => {
          const fresh = isFreshTimestamp(String(now + skew), tol, new Date(now * 1000));
          expect(fresh).toBe(Math.abs(skew) <= tol);
        },
      ),
    );
  });
});

describe("parseEvent (fuzz)", () => {
  const knownEvents = new Set<string>([...OutboundEventNames, "message.received"]);

  it("never throws on arbitrary text or arbitrary JSON", async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string({ unit: "binary" }), fc.json()), (raw) => {
        const parsed = parseEvent(raw);
        expect(Either.isEither(parsed)).toBe(true);
      }),
    );
  });

  it("only ever decodes to a modelled event", async () => {
    await fc.assert(
      fc.property(fc.json(), (raw) => {
        const parsed = parseEvent(raw);
        if (Either.isLeft(parsed)) return;
        const event = parsed.right;
        if (event.field === "message") expect(knownEvents.has(event.event)).toBe(true);
        else expect(event.field).toBe("templates");
      }),
    );
  });

  it("decodes every well-formed message event, tolerating unknown extra fields", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(...knownEvents),
        fc.string({ minLength: 1 }),
        fc.option(fc.oneof(fc.integer(), fc.string()), { nil: undefined }),
        // Prefixed so an extra key can never collide with a modelled field.
        fc.dictionary(
          fc.string().map((k) => `x_${k}`),
          fc.jsonValue(),
        ),
        (event, messageId, timestamp, extra) => {
          const raw = JSON.stringify({
            field: "message",
            event,
            timestamp,
            payload: { ...extra, message_id: messageId },
          });
          const parsed = parseEvent(raw);
          expect(Either.isRight(parsed)).toBe(true);
          if (Either.isRight(parsed)) {
            const decoded = parsed.right;
            expect(
              event === "message.received" ? isInboundEvent(decoded) : isOutboundEvent(decoded),
            ).toBe(true);
          }
        },
      ),
    );
  });

  it("does not let a hostile payload pollute Object.prototype", async () => {
    const hostileKey = fc.constantFrom("__proto__", "constructor", "prototype");
    await fc.assert(
      fc.property(fc.dictionary(fc.oneof(hostileKey, fc.string()), fc.jsonValue()), (payload) => {
        // An object literal's `__proto__` sets the prototype rather than a key, so
        // JSON.stringify would drop it; splice one in the way an attacker sends it.
        const rest = JSON.stringify(payload).slice(1, -1);
        const raw = `{"field":"templates","event":"templates.approved","payload":{"__proto__":{"polluted":true}${rest ? `,${rest}` : ""}}}`;
        expect(Either.isRight(parseEvent(raw))).toBe(true);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      }),
    );
  });
});

describe("toSmsStatus (fuzz)", () => {
  it("is total: any provider string normalises to a known status", async () => {
    await fc.assert(
      fc.property(fc.option(fc.string({ unit: "binary" }), { nil: undefined }), (raw) => {
        expect(SmsStatuses).toContain(toSmsStatus(raw));
      }),
    );
  });

  it("is case-insensitive over the known statuses", async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...SmsStatuses), fc.array(fc.boolean()), (status, flips) => {
        const mixed = [...status]
          .map((c, i) => (flips[i % Math.max(flips.length, 1)] ? c.toUpperCase() : c))
          .join("");
        expect(toSmsStatus(mixed)).toBe(status);
      }),
    );
  });
});
