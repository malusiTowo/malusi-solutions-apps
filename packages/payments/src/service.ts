import { randomUUID } from "node:crypto";
import {
  Config,
  Context,
  Duration,
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Schedule,
} from "effect";
import Stripe from "stripe";
import { PaymentsError, toPaymentsError } from "./errors";
import { decodeSubscriptionSnapshot, type SubscriptionSnapshot } from "./model";

/**
 * Stripe behind an Effect service. Nothing above this file sees a Stripe error
 * or a Stripe object: failures are `PaymentsError`s and subscriptions are
 * `SubscriptionSnapshot`s.
 *
 * Every call has a per-attempt timeout and is retried with jittered exponential
 * backoff while the failure is transient (connection, rate limit, Stripe 5xx).
 * Creates carry an idempotency key that stays the same across those retries, so
 * a retried create can never make two customers or two sessions.
 */

export interface PaymentsConfig {
  readonly secretKey: string;
  /** Per attempt. */
  readonly timeout?: Duration.DurationInput;
  /** Retries after the first attempt, for transient failures only. */
  readonly maxRetries?: number;
  /** Tests point this at a local server. */
  readonly host?: string;
  readonly port?: number;
  readonly protocol?: "http" | "https";
}

export interface CreateCustomerInput {
  readonly metadata: Readonly<Record<string, string>>;
  readonly idempotencyKey: string;
}

export interface CreateCheckoutInput {
  readonly priceId: string;
  readonly customerId: string;
  readonly successUrl: string;
  readonly cancelUrl: string;
  /** Carried back on `checkout.session.completed`. Informational: billing never trusts it. */
  readonly clientReferenceId: string;
  readonly metadata: Readonly<Record<string, string>>;
  readonly quantity?: number;
  readonly idempotencyKey?: string;
}

export interface PaymentsShape {
  readonly createCustomer: (
    input: CreateCustomerInput,
  ) => Effect.Effect<{ readonly id: string }, PaymentsError>;
  /** Subscription-mode Checkout for one price. */
  readonly createCheckoutSession: (
    input: CreateCheckoutInput,
  ) => Effect.Effect<{ readonly id: string; readonly url: string }, PaymentsError>;
  /** The customer portal, where a customer upgrades, downgrades and cancels. */
  readonly createPortalSession: (input: {
    readonly customerId: string;
    readonly returnUrl: string;
  }) => Effect.Effect<{ readonly url: string }, PaymentsError>;
  /** The subscription as Stripe has it now. */
  readonly getSubscription: (
    subscriptionId: string,
  ) => Effect.Effect<SubscriptionSnapshot, PaymentsError>;
}

export class Payments extends Context.Tag("@repo/payments/Payments")<Payments, PaymentsShape>() {}

export const DEFAULT_TIMEOUT = Duration.seconds(10);
export const DEFAULT_MAX_RETRIES = 2;

export const makePayments = (config: PaymentsConfig): PaymentsShape => {
  const timeout = Duration.decode(config.timeout ?? DEFAULT_TIMEOUT);
  const stripe = new Stripe(config.secretKey, {
    typescript: true,
    // Retries are ours, so they share one policy and one idempotency key.
    maxNetworkRetries: 0,
    timeout: Duration.toMillis(timeout),
    ...(config.host === undefined ? {} : { host: config.host }),
    ...(config.port === undefined ? {} : { port: config.port }),
    ...(config.protocol === undefined ? {} : { protocol: config.protocol }),
  });

  const retry = Schedule.exponential(Duration.millis(200)).pipe(
    Schedule.jittered,
    Schedule.intersect(Schedule.recurs(config.maxRetries ?? DEFAULT_MAX_RETRIES)),
  );

  const call = <A>(operation: string, f: (signal: AbortSignal) => Promise<A>) =>
    Effect.tryPromise({
      try: f,
      catch: (cause) => toPaymentsError(operation, cause),
    }).pipe(
      // Backstop for a request the SDK's own timeout does not end.
      Effect.timeoutFail({
        duration: Duration.sum(timeout, Duration.seconds(1)),
        onTimeout: () =>
          new PaymentsError({ reason: "connection", detail: `${operation}: timed out` }),
      }),
      Effect.retry({ schedule: retry, while: (error) => error.retryable }),
      Effect.withSpan(`payments.${operation}`),
    );

  return {
    createCustomer: (input) =>
      call("createCustomer", () =>
        stripe.customers.create(
          { metadata: { ...input.metadata } },
          { idempotencyKey: input.idempotencyKey },
        ),
      ).pipe(Effect.map((customer) => ({ id: customer.id }))),

    createCheckoutSession: (input) => {
      const idempotencyKey = input.idempotencyKey ?? randomUUID();
      return call("createCheckoutSession", () =>
        stripe.checkout.sessions.create(
          {
            mode: "subscription",
            customer: input.customerId,
            line_items: [{ price: input.priceId, quantity: input.quantity ?? 1 }],
            success_url: input.successUrl,
            cancel_url: input.cancelUrl,
            client_reference_id: input.clientReferenceId,
            metadata: { ...input.metadata },
            subscription_data: { metadata: { ...input.metadata } },
          },
          { idempotencyKey },
        ),
      ).pipe(
        Effect.flatMap((session) =>
          session.url === null
            ? Effect.fail(
                new PaymentsError({
                  reason: "provider",
                  detail: "createCheckoutSession: hosted session returned no url",
                }),
              )
            : Effect.succeed({ id: session.id, url: session.url }),
        ),
      );
    },

    createPortalSession: (input) =>
      call("createPortalSession", () =>
        stripe.billingPortal.sessions.create(
          { customer: input.customerId, return_url: input.returnUrl },
          { idempotencyKey: randomUUID() },
        ),
      ).pipe(Effect.map((session) => ({ url: session.url }))),

    getSubscription: (subscriptionId) =>
      call("getSubscription", () => stripe.subscriptions.retrieve(subscriptionId)).pipe(
        Effect.flatMap((subscription) =>
          Either.match(decodeSubscriptionSnapshot(subscription), {
            onLeft: (detail) =>
              Effect.fail(
                new PaymentsError({ reason: "provider", detail: `getSubscription: ${detail}` }),
              ),
            onRight: Effect.succeed,
          }),
        ),
      ),
  };
};

/** Every operation fails with `not_configured`: the shape of a box with no key. */
const notConfigured = (operation: string) =>
  Effect.fail(
    new PaymentsError({
      reason: "not_configured",
      detail: `${operation}: STRIPE_SECRET_KEY unset`,
    }),
  );

export const unconfiguredPayments: PaymentsShape = {
  createCustomer: () => notConfigured("createCustomer"),
  createCheckoutSession: () => notConfigured("createCheckoutSession"),
  createPortalSession: () => notConfigured("createPortalSession"),
  getSubscription: () => notConfigured("getSubscription"),
};

/** Build a layer from an explicit config (tests, scripts). */
export const layerPayments = (config: PaymentsConfig): Layer.Layer<Payments> =>
  Layer.sync(Payments, () => makePayments(config));

/**
 * Default layer: reads `STRIPE_SECRET_KEY` when the layer is built, never at
 * import time. Like `SentLive`, a missing key does not fail the layer — it is
 * merged into an app runtime that builds every branch on first use, and a
 * product without payments must still serve everything else. The first billing
 * call fails with `not_configured` instead.
 */
export const PaymentsLive: Layer.Layer<Payments> = Layer.effect(
  Payments,
  Config.option(Config.redacted("STRIPE_SECRET_KEY")).pipe(
    Effect.map((key) =>
      Option.match(
        Option.filter(key, (value) => Redacted.value(value).trim() !== ""),
        {
          onNone: () => unconfiguredPayments,
          onSome: (value) => makePayments({ secretKey: Redacted.value(value).trim() }),
        },
      ),
    ),
    Effect.orElseSucceed(() => unconfiguredPayments),
  ),
);
