import { runtime as appRuntime } from "@habitual/core";
import { syncClerkEvent } from "@habitual/core/identity";
import { clerkWebhookResponse, receiveClerkWebhook } from "@repo/auth/webhook";
import { Cause } from "effect";
import { env } from "~/env";

// Node runtime: signature verification uses `node:crypto`.
export const runtime = "nodejs";

/**
 * Clerk webhook receiver: users, organizations and memberships, mirrored into the
 * database. Status codes follow the Sent route: 501 unconfigured, 400 missing
 * Svix headers, 401 bad or stale signature, 200 (`ignored`) for events not
 * modelled, 500 only when applying the event failed, so Svix retries it. Applying
 * is version-guarded, so a retried or reordered delivery is harmless.
 */
export async function POST(req: Request): Promise<Response> {
  const outcome = await receiveClerkWebhook(req, {
    secret: env.CLERK_WEBHOOK_SIGNING_SECRET,
    handle: (event) => appRuntime.runPromiseExit(syncClerkEvent(event)),
  });

  switch (outcome._tag) {
    case "Rejected":
      console.warn(`[clerk] rejected webhook: ${outcome.reason}`);
      break;
    case "Ignored":
      console.warn(`[clerk] ignoring ${outcome.eventId}: ${outcome.reason}`);
      break;
    case "Failed":
      console.error(
        `[clerk] handler failed for ${outcome.eventId}:`,
        Cause.isCause(outcome.cause) ? Cause.pretty(outcome.cause) : outcome.cause,
      );
      break;
    case "NotConfigured":
    case "Processed":
      break;
  }

  return clerkWebhookResponse(outcome);
}
