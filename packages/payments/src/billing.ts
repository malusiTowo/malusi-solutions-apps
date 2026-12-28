import { createHash } from "node:crypto";
import { CurrentUser, ForbiddenError, requirePermission, type UnauthorizedError } from "@repo/auth";
import type { Tenant } from "@repo/db/tenant";
import { Clock, Effect, Either, Option } from "effect";
import { BillingCatalog, deriveEntitlements, isPlan, planForPrices, priceForPlan } from "./catalog";
import { BillingConfig, type RedirectFailure, resolveRedirect } from "./config";
import { PaymentsError } from "./errors";
import type { BillingEvent } from "./events";
import {
  isEntitling,
  isTerminal,
  type StoredSubscription,
  type SubscriptionSnapshot,
} from "./model";
import { Payments } from "./service";
import {
  type ApplySubscriptionResult,
  type BillingCustomer,
  BillingStore,
  type BillingStoreError,
} from "./store";

// -- who may bill ------------------------------------------------------------------

/**
 * The tenant a billing session is for: the caller's organization, when the
 * caller is a signed-in member holding `billing:manage` (owners and admins).
 * An API key is refused even with that scope — a checkout page is for a person.
 * The tenant is the verified org id; no argument can name another.
 */
export const requireBillingManager: Effect.Effect<
  Tenant,
  UnauthorizedError | ForbiddenError,
  CurrentUser
> = Effect.gen(function* () {
  const org = yield* requirePermission("billing:manage");
  if (org.authMethod !== "session" || org.userId === null) {
    return yield* new ForbiddenError({ detail: "billing sessions need a signed-in member" });
  }
  return { tenantId: org.orgId, kind: "org" } as const;
});

const tenantMetadata = (tenant: Tenant): Readonly<Record<string, string>> => ({
  tenant_id: tenant.tenantId,
  tenant_kind: tenant.kind,
});

const redirectError = (failure: RedirectFailure, field: string) =>
  failure === "no_app_url"
    ? new PaymentsError({ reason: "not_configured", detail: `${field}: no app URL configured` })
    : new PaymentsError({
        reason: "invalid_request",
        detail: `${field}: not an allowed return URL`,
        publicMessage: `${field} is not an allowed return URL`,
      });

const redirect = (requested: string | null | undefined, fallback: URL | string, field: string) =>
  Effect.flatMap(BillingConfig, (config) =>
    Either.match(resolveRedirect(config, requested, fallback), {
      onLeft: (failure) => Effect.fail(redirectError(failure, field)),
      onRight: Effect.succeed,
    }),
  );

const throttle = (tenant: Tenant) =>
  Effect.gen(function* () {
    const config = yield* BillingConfig;
    const now = yield* Clock.currentTimeMillis;
    if (!config.sessionLimiter.take(`${tenant.kind}:${tenant.tenantId}`, now)) {
      return yield* new PaymentsError({
        reason: "rate_limited",
        detail: "billing session limit reached for tenant",
      });
    }
  });

/** Same tenant, same key: a retried or concurrent first checkout reuses one Stripe customer. */
const customerIdempotencyKey = (tenant: Tenant): string =>
  `billing-customer:${createHash("sha256").update(`${tenant.kind}:${tenant.tenantId}`).digest("hex")}`;

/**
 * The tenant's Stripe customer, creating and linking one on first use. The link
 * is written *before* any checkout exists, so every later webhook for this
 * customer resolves to this tenant whatever order Stripe delivers them in.
 */
export const ensureCustomer = (
  tenant: Tenant,
): Effect.Effect<BillingCustomer, PaymentsError | BillingStoreError, BillingStore | Payments> =>
  Effect.gen(function* () {
    const store = yield* BillingStore;
    const existing = yield* store.findCustomer(tenant);
    if (Option.isSome(existing)) return existing.value;
    const payments = yield* Payments;
    const created = yield* payments.createCustomer({
      metadata: tenantMetadata(tenant),
      idempotencyKey: customerIdempotencyKey(tenant),
    });
    return yield* store.linkCustomer(tenant, created.id);
  });

// -- checkout and the portal -------------------------------------------------------

export interface StartCheckoutInput {
  readonly plan: string;
  readonly successUrl?: string | null;
  readonly cancelUrl?: string | null;
}

export const startCheckout = (
  input: StartCheckoutInput,
): Effect.Effect<
  { readonly id: string; readonly url: string },
  PaymentsError | BillingStoreError | UnauthorizedError | ForbiddenError,
  CurrentUser | Payments | BillingStore | BillingCatalog | BillingConfig
> =>
  Effect.gen(function* () {
    const tenant = yield* requireBillingManager;
    const catalog = yield* BillingCatalog;
    if (!isPlan(catalog, input.plan)) {
      return yield* new PaymentsError({
        reason: "invalid_request",
        detail: `unknown plan ${input.plan}`,
        publicMessage: "Unknown plan",
      });
    }
    const priceId = priceForPlan(catalog, input.plan);
    if (priceId === null) {
      return yield* new PaymentsError({
        reason: "invalid_request",
        detail: `no price configured for plan ${input.plan}`,
        publicMessage: "That plan cannot be purchased",
      });
    }
    const successUrl = yield* redirect(input.successUrl, "/account?billing=success", "successUrl");
    const cancelUrl = yield* redirect(input.cancelUrl, "/account?billing=cancelled", "cancelUrl");
    yield* throttle(tenant);

    const store = yield* BillingStore;
    const subscriptions = yield* store.listSubscriptions(tenant);
    if (subscriptions.some((subscription) => isEntitling(subscription.status))) {
      // A second Checkout would start a second, parallel subscription. Plan
      // changes go through the portal, which updates the existing one.
      return yield* new PaymentsError({
        reason: "conflict",
        detail: "tenant already has an entitling subscription",
        publicMessage: "Already subscribed; manage the plan from the billing portal",
      });
    }

    const customer = yield* ensureCustomer(tenant);
    const payments = yield* Payments;
    return yield* payments.createCheckoutSession({
      priceId,
      customerId: customer.stripeCustomerId,
      successUrl,
      cancelUrl,
      clientReferenceId: tenant.tenantId,
      metadata: tenantMetadata(tenant),
    });
  });

export const openBillingPortal = (input: {
  readonly returnUrl?: string | null;
}): Effect.Effect<
  { readonly url: string },
  PaymentsError | BillingStoreError | UnauthorizedError | ForbiddenError,
  CurrentUser | Payments | BillingStore | BillingConfig
> =>
  Effect.gen(function* () {
    const tenant = yield* requireBillingManager;
    const config = yield* BillingConfig;
    const returnUrl = yield* redirect(
      input.returnUrl,
      config.portalReturnUrl ?? "/account",
      "returnUrl",
    );
    yield* throttle(tenant);

    const store = yield* BillingStore;
    const customer = yield* store.findCustomer(tenant);
    if (Option.isNone(customer)) {
      return yield* new PaymentsError({
        reason: "not_found",
        detail: "tenant has no Stripe customer",
        publicMessage: "No billing account yet; subscribe first",
      });
    }
    const payments = yield* Payments;
    return yield* payments.createPortalSession({
      customerId: customer.value.stripeCustomerId,
      returnUrl,
    });
  });

// -- reading -----------------------------------------------------------------------

export interface BillingOverview {
  readonly plan: string;
  readonly features: ReadonlyArray<string>;
  /** The subscription that matters most: entitling first, then the most recent. */
  readonly subscription: StoredSubscription | null;
}

export const billingOverview = (
  tenant: Tenant,
): Effect.Effect<BillingOverview, BillingStoreError, BillingStore | BillingCatalog> =>
  Effect.gen(function* () {
    const store = yield* BillingStore;
    const catalog = yield* BillingCatalog;
    const now = new Date(yield* Clock.currentTimeMillis);
    const subscriptions = yield* store.listSubscriptions(tenant);
    const derived = deriveEntitlements(catalog, subscriptions, now);
    const ranked = [...subscriptions].sort(
      (a, b) =>
        Number(isEntitling(b.status)) - Number(isEntitling(a.status)) ||
        b.lastEventAt.getTime() - a.lastEventAt.getTime(),
    );
    return {
      plan: derived.plan,
      features: derived.entitlements.map((entitlement) => entitlement.feature),
      subscription: ranked[0] ?? null,
    };
  });

// -- webhook sync ------------------------------------------------------------------

export type SyncSkipReason =
  | "no_subscription"
  | "no_customer"
  | "customer_not_linked"
  | "customer_mismatch";

export type SyncResult =
  | { readonly _tag: "Applied"; readonly tenant: Tenant; readonly plan: string }
  | { readonly _tag: "Stale" }
  | { readonly _tag: "Skipped"; readonly reason: SyncSkipReason };

const skipped = (reason: SyncSkipReason, event: BillingEvent): Effect.Effect<SyncResult> =>
  Effect.as(
    Effect.logWarning("billing event skipped").pipe(
      Effect.annotateLogs({ eventId: event.eventId, eventType: event.eventType, reason }),
    ),
    { _tag: "Skipped", reason } as const,
  );

const apply = (
  tenant: Tenant,
  snapshot: SubscriptionSnapshot,
  observedAt: Date,
  allowEqual: boolean,
): Effect.Effect<ApplySubscriptionResult, BillingStoreError, BillingStore | BillingCatalog> =>
  Effect.gen(function* () {
    const store = yield* BillingStore;
    const catalog = yield* BillingCatalog;
    const now = new Date(yield* Clock.currentTimeMillis);
    const resolved = planForPrices(catalog, snapshot.priceIds);
    return yield* store.applySubscription({
      tenant,
      snapshot,
      plan: resolved?.plan ?? null,
      priceId: resolved?.priceId ?? snapshot.priceIds[0] ?? null,
      observedAt,
      allowEqual,
      derive: (subscriptions) => deriveEntitlements(catalog, subscriptions, now),
    });
  });

const toResult = (tenant: Tenant, result: ApplySubscriptionResult): SyncResult =>
  result._tag === "Applied"
    ? { _tag: "Applied", tenant, plan: result.derived.plan }
    : { _tag: "Stale" };

/**
 * Apply a verified, decoded billing event. Idempotent, and safe under any
 * delivery order:
 *
 * - The tenant comes from `billing_customers`, written by `ensureCustomer`
 *   before the checkout existed — never from the event's metadata. An event for
 *   a customer we never linked is skipped (acknowledged, not retried).
 * - A subscription row only moves forward: an older event is stale, and a
 *   terminal status (`canceled`) is final, so a late `updated` cannot
 *   re-activate a cancelled plan.
 * - Stripe stamps events to the second, so two can tie. On a tie the event
 *   cannot say which came last; Stripe's current state can, so the subscription
 *   is re-fetched and that is applied instead.
 * - `checkout.session.completed` carries only the subscription id, so it always
 *   re-fetches. It may arrive before or after `customer.subscription.created`;
 *   either way the row converges on Stripe's state.
 */
export const syncSubscriptionEvent = (
  event: BillingEvent,
): Effect.Effect<
  SyncResult,
  PaymentsError | BillingStoreError,
  Payments | BillingStore | BillingCatalog
> =>
  Effect.gen(function* () {
    const store = yield* BillingStore;
    const payments = yield* Payments;

    if (event._tag === "CheckoutCompleted") {
      if (event.subscriptionId === null) return yield* skipped("no_subscription", event);
      if (event.customerId === null) return yield* skipped("no_customer", event);
      const tenant = yield* store.findTenantByCustomer(event.customerId);
      if (Option.isNone(tenant)) return yield* skipped("customer_not_linked", event);
      const snapshot = yield* payments.getSubscription(event.subscriptionId);
      if (snapshot.customerId !== event.customerId) {
        return yield* skipped("customer_mismatch", event);
      }
      const result = yield* apply(tenant.value, snapshot, event.occurredAt, true);
      return toResult(tenant.value, result);
    }

    const { subscription } = event;
    const tenant = yield* store.findTenantByCustomer(subscription.customerId);
    if (Option.isNone(tenant)) return yield* skipped("customer_not_linked", event);

    const result = yield* apply(tenant.value, subscription, event.occurredAt, false);
    if (
      result._tag === "Stale" &&
      !isTerminal(result.current.status) &&
      result.current.lastEventAt.getTime() === event.occurredAt.getTime()
    ) {
      const fresh = yield* payments.getSubscription(subscription.subscriptionId).pipe(
        Effect.map(Option.some),
        // Gone from Stripe: nothing fresher to apply, and the stored row stands.
        Effect.catchIf(
          (error) => error.reason === "not_found",
          () => Effect.succeedNone,
        ),
      );
      if (Option.isSome(fresh) && fresh.value.customerId === subscription.customerId) {
        return toResult(
          tenant.value,
          yield* apply(tenant.value, fresh.value, event.occurredAt, true),
        );
      }
    }
    return toResult(tenant.value, result);
  });
