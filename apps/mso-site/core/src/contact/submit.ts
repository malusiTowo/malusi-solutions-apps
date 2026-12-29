import { Clock, Effect, Either } from "effect";
import { type ContactAlerts, raise } from "./alerts";
import { Challenge, type ChallengeError } from "./challenge";
import { type Lead, LeadStore, makeLead } from "./leads";
import { MIN_FILL_MS } from "./limits";
import { LeadMailer, MailError } from "./mailer";
import {
  CONFIRMATION_LIMIT,
  INBOX_LIMIT,
  RateLimiter,
  SENDER_LIMIT,
  senderSubject,
} from "./rate-limit";
import type { ContactReply } from "./reply";
import type { ContactSubmission } from "./submission";

export type ContactServices = LeadStore | LeadMailer | RateLimiter | Challenge | ContactAlerts;

export interface SubmitOptions {
  /** The sender's network address. Hashed for rate limiting, and never stored or logged. */
  readonly address: string;
  readonly sendConfirmation: boolean;
}

/** Scripts fill in the hidden field or answer instantly. The form itself does neither. */
export const looksAutomated = (submission: ContactSubmission): boolean =>
  submission.website !== "" || submission.elapsedMs < MIN_FILL_MS;

const onChallengeError = (error: ChallengeError) =>
  error.reason === "rejected"
    ? Effect.succeed<ContactReply>({ status: "challenge_failed" })
    : raise({ kind: "challenge_unavailable", reason: error.reason }).pipe(
        Effect.as<ContactReply>({ status: "unavailable" }),
      );

const notify = (lead: Lead) =>
  Effect.gen(function* () {
    const inbox = yield* (yield* RateLimiter).hit(INBOX_LIMIT, "everyone");
    if (!inbox.allowed) {
      yield* raise({ kind: "email_held", reason: "inbox_limit", reference: lead.submissionId });
      return yield* new MailError({ reason: "inbox_limit", retryable: false });
    }
    yield* (yield* LeadMailer)
      .notify(lead)
      .pipe(
        Effect.tapError((error) =>
          raise({ kind: "email_failed", reason: error.reason, reference: lead.submissionId }),
        ),
      );
  });

/** A courtesy: a failure is reported and changes nothing for the visitor. */
const confirm = (lead: Lead) =>
  Effect.gen(function* () {
    const limit = yield* (yield* RateLimiter).hit(CONFIRMATION_LIMIT, lead.email.toLowerCase());
    if (limit.allowed) yield* (yield* LeadMailer).confirm(lead);
  }).pipe(
    Effect.catchTag("MailError", (error) =>
      raise({ kind: "confirmation_failed", reason: error.reason, reference: lead.submissionId }),
    ),
  );

/**
 * One enquiry, from decoded submission to reply. It is stored before any email is
 * attempted, and it is accepted when at least one of the two worked. The visitor is
 * told it failed only when nobody would ever have seen it.
 */
export const submitEnquiry = (
  submission: ContactSubmission,
  options: SubmitOptions,
): Effect.Effect<ContactReply, never, ContactServices> =>
  Effect.gen(function* () {
    if (looksAutomated(submission)) {
      yield* Effect.logInfo("contact: automated submission dropped");
      return { status: "accepted" } as const;
    }

    const sender = yield* (yield* RateLimiter).hit(SENDER_LIMIT, senderSubject(options.address));
    if (!sender.allowed) {
      return { status: "rate_limited", retryAfterSeconds: sender.retryAfterSeconds } as const;
    }

    const challenge = yield* Effect.either((yield* Challenge).verify(submission.challenge));
    if (Either.isLeft(challenge)) return yield* onChallengeError(challenge.left);

    const { website: _w, elapsedMs: _e, challenge: _c, submissionId, ...details } = submission;
    const lead = makeLead(details, submissionId, new Date(yield* Clock.currentTimeMillis));
    const store = yield* LeadStore;

    const saved = yield* Effect.either(store.save(lead));
    if (Either.isLeft(saved)) {
      yield* raise({
        kind: "storage_failed",
        reason: saved.left.reason,
        reference: submissionId,
      });
    } else if (saved.right === "duplicate") {
      return { status: "accepted" } as const;
    }

    const notified = Either.isRight(yield* Effect.either(notify(lead)));
    if (Either.isRight(saved)) {
      yield* store
        .markDelivery(submissionId, notified ? "notified" : "undelivered")
        .pipe(
          Effect.catchTag("StorageError", (error) =>
            raise({ kind: "storage_failed", reason: error.reason, reference: submissionId }),
          ),
        );
    } else if (!notified) {
      return { status: "unavailable" } as const;
    }

    if (options.sendConfirmation) yield* confirm(lead);
    return { status: "accepted" } as const;
  });
