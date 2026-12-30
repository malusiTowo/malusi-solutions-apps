import type { EmailClient, SendEmailInput } from "@repo/email";
import { Context, Data, Effect, Layer, Schedule } from "effect";
import { createElement } from "react";
import { confirmationEmailCopy } from "../content/confirmation-email";
import type { ContactConfig } from "../deployment";
import { LeadConfirmation, leadConfirmationPlainText, LeadNotification } from "./emails";
import type { Lead } from "./leads";

export class MailError extends Data.TaggedError("MailError")<{
  /** `timeout`, `unreachable` or `http_<status>`. Never the provider's message. */
  readonly reason: string;
  readonly retryable: boolean;
}> {}

interface LeadMailerShape {
  readonly notify: (lead: Lead) => Effect.Effect<void, MailError>;
  readonly confirm: (lead: Lead) => Effect.Effect<void, MailError>;
}

export class LeadMailer extends Context.Tag("@mso-site/core/LeadMailer")<
  LeadMailer,
  LeadMailerShape
>() {}

/**
 * 409 is Resend saying the same idempotency key is still in progress, which happens
 * when a retry follows an attempt that timed out here but not there.
 */
const isRetryable = (status: number) => status === 409 || status === 429 || status >= 500;

const attempt = (client: EmailClient, message: SendEmailInput): Effect.Effect<void, MailError> =>
  Effect.tryPromise({
    try: () => client.sendEmail(message),
    catch: () => new MailError({ reason: "unreachable", retryable: true }),
  }).pipe(
    Effect.timeoutFail({
      duration: "5 seconds",
      onTimeout: () => new MailError({ reason: "timeout", retryable: true }),
    }),
    Effect.flatMap(({ error, statusCode }) => {
      if (error === null) return Effect.void;
      return Effect.fail(
        statusCode === null
          ? new MailError({ reason: "unreachable", retryable: true })
          : new MailError({ reason: `http_${statusCode}`, retryable: isRetryable(statusCode) }),
      );
    }),
  );

const retryPolicy = Schedule.exponential("300 millis").pipe(Schedule.intersect(Schedule.recurs(2)));

export const leadMailerLayer = (
  client: EmailClient,
  config: Pick<ContactConfig, "recipient" | "sender">,
): Layer.Layer<LeadMailer> =>
  Layer.succeed(LeadMailer, {
    notify: (lead) =>
      attempt(client, {
        from: config.sender,
        to: config.recipient,
        replyTo: lead.email,
        subject: `New enquiry from ${lead.name}`,
        react: createElement(LeadNotification, { lead }),
        // Makes the retries safe, and any repeat that reaches here while the database is down.
        idempotencyKey: `lead-${lead.submissionId}`,
      }).pipe(Effect.retry({ schedule: retryPolicy, while: (error) => error.retryable })),
    confirm: (lead) => {
      const copy = confirmationEmailCopy(lead.locale);
      return attempt(client, {
        from: config.sender,
        to: lead.email,
        subject: copy.subject,
        react: createElement(LeadConfirmation, { locale: lead.locale }),
        text: leadConfirmationPlainText(lead.locale),
        idempotencyKey: `confirmation-${lead.submissionId}`,
      });
    },
  });
