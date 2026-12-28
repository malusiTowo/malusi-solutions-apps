import { Data } from "effect";
import Stripe from "stripe";

/**
 * Why a payments operation failed. The first five are names `@repo/api` maps to
 * transport codes (`BAD_USER_INPUT`, `NOT_FOUND`, `CONFLICT`,
 * `TOO_MANY_REQUESTS`, `TIMEOUT`). `not_configured` and `provider` are server
 * faults and deliberately unmapped, so they stay masked.
 */
export type PaymentsErrorReason =
  | "invalid_request"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "connection"
  | "not_configured"
  | "provider";

/**
 * A classified error reaches the client verbatim, so its message is fixed per
 * reason and never Stripe's own (which quotes customer, price and request ids).
 * A call site may pass a `publicMessage` written for the client instead.
 */
const REASON_MESSAGES: Readonly<Record<PaymentsErrorReason, string>> = {
  invalid_request: "The billing request was rejected",
  not_found: "Billing record not found",
  conflict: "The billing request conflicts with the current subscription",
  rate_limited: "Too many billing requests; try again shortly",
  connection: "The billing provider could not be reached",
  not_configured: "Billing is not configured",
  provider: "The billing provider failed",
};

export class PaymentsError extends Data.TaggedError("PaymentsError")<{
  readonly reason: PaymentsErrorReason;
  /** For logs and tests. Never sent to the caller. */
  readonly detail: string;
  readonly publicMessage?: string;
  /** Stripe's HTTP status, when the failure came from an API response. */
  readonly status?: number;
  readonly cause?: unknown;
}> {
  override get message(): string {
    return this.publicMessage ?? REASON_MESSAGES[this.reason];
  }

  /** Transient: worth retrying the same request (with the same idempotency key). */
  get retryable(): boolean {
    return (
      this.reason === "connection" ||
      this.reason === "rate_limited" ||
      (this.reason === "provider" && this.status !== undefined && this.status >= 500)
    );
  }
}

/**
 * Normalise anything the Stripe SDK throws. Switches on the SDK's error classes
 * (stable since v8) and, for invalid requests, the HTTP status.
 */
export const toPaymentsError = (operation: string, cause: unknown): PaymentsError => {
  const errors = Stripe.errors;
  const status =
    cause instanceof errors.StripeError && typeof cause.statusCode === "number"
      ? cause.statusCode
      : undefined;
  const make = (reason: PaymentsErrorReason) =>
    new PaymentsError({
      reason,
      detail: `${operation}: ${cause instanceof Error ? cause.message : "Stripe request failed"}`,
      cause,
      ...(status === undefined ? {} : { status }),
    });

  if (cause instanceof errors.StripeConnectionError) return make("connection");
  if (cause instanceof errors.StripeRateLimitError) return make("rate_limited");
  if (cause instanceof errors.StripeIdempotencyError) return make("conflict");
  if (cause instanceof errors.StripeCardError) return make("invalid_request");
  if (cause instanceof errors.StripeInvalidRequestError) {
    return make(status === 404 ? "not_found" : "invalid_request");
  }
  // Authentication and permission errors are our misconfiguration, API errors
  // are Stripe's: neither is the caller's fault, so both stay masked.
  return make("provider");
};
