import { createEmailClient, type EmailClient } from "@repo/email";
import { Layer, ManagedRuntime } from "effect";
import { databaseLayer } from "../db";
import type { ContactConfig } from "../deployment";
import { ContactAlerts, type ReportAlert } from "./alerts";
import { NoChallenge, turnstileLayer } from "./challenge";
import { LeadStoreLive } from "./leads";
import { leadMailerLayer } from "./mailer";
import { rateLimiterLayer } from "./rate-limit";

/** Everything a submission needs, over whichever database and email client are provided. */
export const contactServices = (
  config: Omit<ContactConfig, "databaseUrl" | "resendApiKey">,
  email: EmailClient,
) =>
  Layer.mergeAll(
    LeadStoreLive,
    rateLimiterLayer(config.hashSecret),
    leadMailerLayer(email, config),
    config.turnstile === undefined ? NoChallenge : turnstileLayer(config.turnstile.secret),
  );

/** One runtime per server instance, reused across requests. */
export const makeContactRuntime = (config: ContactConfig, report: ReportAlert) =>
  ManagedRuntime.make(
    contactServices(config, createEmailClient(config.resendApiKey)).pipe(
      Layer.provide(databaseLayer(config.databaseUrl)),
      Layer.provideMerge(Layer.succeed(ContactAlerts, report)),
    ),
  );
