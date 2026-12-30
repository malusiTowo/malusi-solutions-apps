import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
import { and, eq, lt, sql } from "@repo/db/orm";
import { Context, Effect, Layer } from "effect";
import { contactRateLimits, Database } from "../db";
import { ContactAlerts, raise } from "./alerts";
import { makeStorage, type StorageError } from "./storage";

interface RateLimit {
  readonly name: string;
  readonly max: number;
  readonly windowSeconds: number;
}

/** One sender, so a script can't work through the form. */
export const SENDER_LIMIT: RateLimit = { name: "sender", max: 5, windowSeconds: 600 };
/** Everyone together, so a distributed flood can't bury the inbox. Leads are still stored. */
export const INBOX_LIMIT: RateLimit = { name: "inbox", max: 40, windowSeconds: 3600 };
/** One address, so the form can't be used to send mail to somebody else over and over. */
export const CONFIRMATION_LIMIT: RateLimit = {
  name: "confirmation",
  max: 1,
  windowSeconds: 86_400,
};
/** Everyone together: a flood of confirmations still can't bury the mailbox. */
export const CONFIRMATION_SITE_LIMIT: RateLimit = {
  name: "confirmation_site",
  max: 40,
  windowSeconds: 3600,
};
/** Every browser together: one report says the widget is broken as well as a thousand do. */
export const WIDGET_LIMIT: RateLimit = { name: "widget", max: 1, windowSeconds: 3600 };

type RateLimitResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

interface RateLimiterShape {
  /** Count one use of `limit` by `subject`, and say whether it is still within bounds. */
  readonly hit: (limit: RateLimit, subject: string) => Effect.Effect<RateLimitResult>;
  /** Whether the next `hit` would still be allowed, without counting a use. */
  readonly peek: (limit: RateLimit, subject: string) => Effect.Effect<RateLimitResult>;
}

export class RateLimiter extends Context.Tag("@mso-site/core/RateLimiter")<
  RateLimiter,
  RateLimiterShape
>() {}

/**
 * What identifies a sender. An IPv6 customer controls at least a /64, so the first
 * four groups stand for all of them. Anything that isn't an address shares a bucket.
 */
export const senderSubject = (address: string): string => {
  if (!isIPv6(address)) return address;
  const [head = "", tail] = address.toLowerCase().split("::");
  const groups = head === "" ? [] : head.split(":");
  const rest = tail === undefined || tail === "" ? [] : tail.split(":");
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - groups.length - rest.length);
  return [...groups, ...Array.from({ length: zeros }, () => "0"), ...rest]
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
};

const toResult = (limit: RateLimit, hits: number, retryAfterSeconds: number): RateLimitResult =>
  hits <= limit.max
    ? { allowed: true }
    : { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterSeconds)) };

const UNSCOPED_BECAUSE = "rate-limit counters are shared by every visitor and hold no tenant data";

const MAX_FALLBACK_KEYS = 5000;

/** Counts within this one instance, for when the shared counters can't be reached. */
const makeFallbackCounter = () => {
  const windows = new Map<string, { endsAt: number; hits: number }>();
  const currentWindow = (limit: RateLimit, key: string, now: number) => {
    const open = windows.get(key);
    return open !== undefined && open.endsAt > now
      ? open
      : { endsAt: now + limit.windowSeconds * 1000, hits: 0 };
  };
  return {
    hit: (limit: RateLimit, key: string): RateLimitResult => {
      const now = Date.now();
      const current = currentWindow(limit, key, now);
      current.hits += 1;
      if (windows.size >= MAX_FALLBACK_KEYS) windows.clear();
      windows.set(key, current);
      return toResult(limit, current.hits, (current.endsAt - now) / 1000);
    },
    peek: (limit: RateLimit, key: string): RateLimitResult => {
      const now = Date.now();
      const current = currentWindow(limit, key, now);
      return toResult(limit, current.hits + 1, (current.endsAt - now) / 1000);
    },
  };
};

const windowEndsAt = (seconds: number) =>
  sql`to_timestamp((floor(extract(epoch from now()) / ${seconds}::int) + 1) * ${seconds}::int)`;

/**
 * Serverless instances share no memory, so the counters live in Postgres: one
 * atomic upsert per hit, on the database's clock. If the database is down the limit
 * still applies per instance, which keeps the email-only path from being unlimited.
 */
export const rateLimiterLayer = (
  hashSecret: string,
): Layer.Layer<RateLimiter, never, Database | ContactAlerts> =>
  Layer.effect(
    RateLimiter,
    Effect.gen(function* () {
      const run = makeStorage(yield* Database, UNSCOPED_BECAUSE);
      const report = yield* ContactAlerts;
      const countLocally = makeFallbackCounter();
      const counterKey = (limit: RateLimit, subject: string) =>
        `${limit.name}:${createHmac("sha256", hashSecret).update(subject).digest("hex")}`;

      return {
        hit: (limit, subject) => {
          const key = counterKey(limit, subject);
          return run("rateLimit.hit", (db) =>
            db
              .insert(contactRateLimits)
              .values({ key, windowEndsAt: windowEndsAt(limit.windowSeconds) })
              .onConflictDoUpdate({
                target: [contactRateLimits.key, contactRateLimits.windowEndsAt],
                set: { hits: sql`${contactRateLimits.hits} + 1` },
              })
              .returning({
                hits: contactRateLimits.hits,
                endsIn: sql<string>`extract(epoch from ${contactRateLimits.windowEndsAt} - now())`,
              }),
          ).pipe(
            Effect.map(([row]) =>
              toResult(limit, row?.hits ?? 1, Number(row?.endsIn ?? limit.windowSeconds)),
            ),
            Effect.catchTag("StorageError", (error) =>
              raise({ kind: "rate_limiter_unavailable", reason: error.reason }).pipe(
                Effect.zipRight(Effect.sync(() => countLocally.hit(limit, key))),
              ),
            ),
            Effect.provideService(ContactAlerts, report),
          );
        },
        peek: (limit, subject) => {
          const key = counterKey(limit, subject);
          return run("rateLimit.peek", (db) =>
            db
              .select({
                hits: contactRateLimits.hits,
                endsIn: sql<string>`extract(epoch from ${contactRateLimits.windowEndsAt} - now())`,
              })
              .from(contactRateLimits)
              .where(
                and(
                  eq(contactRateLimits.key, key),
                  eq(contactRateLimits.windowEndsAt, windowEndsAt(limit.windowSeconds)),
                ),
              ),
          ).pipe(
            Effect.map(([row]) =>
              toResult(limit, (row?.hits ?? 0) + 1, Number(row?.endsIn ?? limit.windowSeconds)),
            ),
            Effect.catchTag("StorageError", (error) =>
              raise({ kind: "rate_limiter_unavailable", reason: error.reason }).pipe(
                Effect.zipRight(Effect.sync(() => countLocally.peek(limit, key))),
              ),
            ),
            Effect.provideService(ContactAlerts, report),
          );
        },
      };
    }),
  );

/** Counters whose window has closed say nothing any more. */
export const deleteExpiredCounters: Effect.Effect<void, StorageError, Database> = Effect.gen(
  function* () {
    const run = makeStorage(yield* Database, UNSCOPED_BECAUSE);
    yield* run("rateLimit.deleteExpired", (db) =>
      db.delete(contactRateLimits).where(lt(contactRateLimits.windowEndsAt, sql`now()`)),
    );
  },
);
