import type { DbError } from "@repo/db";
import { applyClerkEvent, type ClerkSyncEvent } from "@repo/auth/webhook";
import type { Effect } from "effect";
import { type Database, clerkSyncHandler } from "../db";

/**
 * Server-only: applies a verified, decoded Clerk event to Habitual's tables. The
 * route verifies and decodes with `@repo/auth/webhook`; this is the product half.
 */
export const syncClerkEvent = (event: ClerkSyncEvent): Effect.Effect<void, DbError, Database> =>
  applyClerkEvent(clerkSyncHandler, event);
