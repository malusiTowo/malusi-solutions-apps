import { createHash, timingSafeEqual } from "node:crypto";
import { Cause, Effect, Exit, Layer } from "effect";
import { databaseLayer } from "../db";
import { type DeploymentEnv, isPreviewMode } from "../deployment";
import { ContactAlerts, raise, type ReportAlert } from "./alerts";
import { LeadStore, LeadStoreLive } from "./leads";
import { RateLimiter, rateLimiterLayer } from "./rate-limit";

/** The daily job: delete what is past its retention, and flag leads nobody was told about. */
export const maintainLeads = Effect.gen(function* () {
  const leads = yield* LeadStore;
  const stuck = yield* leads.countStuck;
  if (stuck > 0) yield* raise({ kind: "lead_stuck", reason: `count_${stuck}` });
  yield* (yield* RateLimiter).deleteExpired;
  return { deleted: yield* leads.deleteExpired };
});

const digest = (value: string) => createHash("sha256").update(value).digest();

const isAuthorized = (headers: Headers, secret: string): boolean =>
  timingSafeEqual(digest(headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));

/**
 * The cron endpoint. It keeps working while the form is switched off, because stored
 * leads still have to expire. Anything short of the right secret is a 404.
 */
export const handleMaintenanceRequest = async (
  request: Request,
  env: DeploymentEnv,
  report: ReportAlert,
): Promise<Response> => {
  const { CRON_SECRET: secret, DATABASE_URL: url } = env;
  if (isPreviewMode(env) || !secret || !url || !isAuthorized(request.headers, secret)) {
    return new Response(null, { status: 404 });
  }
  const alerts = Layer.succeed(ContactAlerts, report);
  const services = Layer.merge(LeadStoreLive, rateLimiterLayer(secret)).pipe(
    Layer.provide(databaseLayer(url)),
    Layer.provideMerge(alerts),
  );
  const exit = await Effect.runPromiseExit(maintainLeads.pipe(Effect.provide(services)));
  if (Exit.isSuccess(exit)) return Response.json(exit.value);
  const error = Cause.squash(exit.cause);
  report({
    kind: "retention_failed",
    reason:
      typeof error === "object" && error !== null && "reason" in error
        ? String(error.reason)
        : "unexpected",
  });
  return new Response(null, { status: 500 });
};
