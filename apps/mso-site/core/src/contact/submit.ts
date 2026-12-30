import { Clock, Effect, Either } from "effect";
import { type ContactAlerts, raise } from "./alerts";
import { Challenge, type ChallengeError } from "./challenge";
import { type Lead, LeadStore, makeLead } from "./leads";
import { MIN_FILL_MS } from "./limits";
import { LeadMailer, MailError } from "./mailer";
import {
  CONFIRMATION_LIMIT,
  CONFIRMATION_SITE_LIMIT,
  INBOX_LIMIT,
  RateLimiter,
  SENDER_LIMIT,
  senderSubject,
} from "./rate-limit";
import type { ContactReply } from "./reply";
import type { StorageError } from "./storage";
import type { ContactSubmission } from "./submission";

export type ContactServices = LeadStore | LeadMailer | RateLimiter | Challenge | ContactAlerts;

interface SubmitOptions {
  /** The sender's network address. Hashed for rate limiting, and never stored or logged. */
  readonly address: string;
  readonly sendConfirmation: boolean;
}

/** Scripts fill in the hidden field or answer instantly. The form itself does neither. */
const looksAutomated = (submission: ContactSubmission): boolean =>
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

/**
 * A courtesy: a failure or a hit rate limit is reported and changes nothing for the
 * visitor. The lead stays stored; only this email is skipped.
 */
const confirm = (lead: Lead) =>
  Effect.gen(function* () {
    const limiter = yield* RateLimiter;
    const siteOpen = yield* limiter.peek(CONFIRMATION_SITE_LIMIT, "everyone");
    if (!siteOpen.allowed) {
      yield* raise({
        kind: "confirmation_failed",
        reason: "site_limit",
        reference: lead.submissionId,
      });
      return;
    }
    const perAddress = yield* limiter.hit(CONFIRMATION_LIMIT, lead.email.toLowerCase());
    if (!perAddress.allowed) {
      yield* raise({
        kind: "confirmation_failed",
        reason: "address_limit",
        reference: lead.submissionId,
      });
      return;
    }
    const site = yield* limiter.hit(CONFIRMATION_SITE_LIMIT, "everyone");
    if (!site.allowed) {
      yield* raise({
        kind: "confirmation_failed",
        reason: "site_limit",
        reference: lead.submissionId,
      });
      return;
    }
    yield* (yield* LeadMailer).confirm(lead);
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

    const {
      website: _w,
      elapsedMs: _e,
      challenge: _c,
      locale,
      submissionId,
      ...details
    } = submission;
    const lead = makeLead(details, submissionId, new Date(yield* Clock.currentTimeMillis), locale);
    const store = yield* LeadStore;
    const reportStorageFailure = ({ reason }: StorageError) =>
      raise({
        kind: "storage_failed",
        reason,
        reference: submissionId,
        locale: lead.locale,
      });

    const saved = yield* Effect.either(store.save(lead));
    if (Either.isLeft(saved)) {
      yield* reportStorageFailure(saved.left);
    } else if (saved.right === "duplicate") {
      return { status: "accepted" } as const;
    }

    const notified = Either.isRight(yield* Effect.either(notify(lead)));
    if (Either.isRight(saved)) {
      yield* store
        .markDelivery(submissionId, notified ? "notified" : "undelivered")
        .pipe(Effect.catchTag("StorageError", reportStorageFailure));
    } else if (!notified) {
      return { status: "unavailable" } as const;
    }

    if (options.sendConfirmation) yield* confirm(lead);
    return { status: "accepted" } as const;
  });
