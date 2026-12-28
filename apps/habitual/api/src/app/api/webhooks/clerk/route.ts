import { runtime as appRuntime } from "@habitual/core";
import { syncClerkEvent } from "@habitual/core/identity";
import { defineWebhook } from "@repo/webhooks";
import { clerkWebhook } from "@repo/webhooks/clerk";
import { env } from "~/env";

// Node runtime: signature verification uses `node:crypto`.
export const runtime = "nodejs";

/**
 * Clerk webhook receiver: users, organizations and memberships, mirrored into the
 * database. The ledger drops a redelivered event once it has been applied, and
 * the sync's version guards keep reordered ones harmless.
 */
export const POST = defineWebhook({
  ...clerkWebhook(),
  secret: env.CLERK_WEBHOOK_SIGNING_SECRET,
  runtime: appRuntime,
  handle: syncClerkEvent,
});
