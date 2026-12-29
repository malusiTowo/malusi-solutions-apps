/**
 * Stripe billing, as Effect services, plus the original plain helpers.
 *
 * - `Payments` / `PaymentsLive`: checkout, customer portal, subscription reads.
 * - `BillingStore`: implemented by a product over its own tables.
 * - `BillingCatalog`: a product's plans and the prices that sell them.
 * - `Entitlements`, `requirePlan`, `requireEntitlement`: server-side gating.
 * - `syncSubscriptionEvent`: applies a verified Stripe webhook.
 *
 * `createStripeClient`, `createCheckoutSession` and `constructWebhookEvent` are
 * kept as they were for existing callers.
 */
export {
  constructWebhookEvent,
  createCheckoutSession,
  type CheckoutSessionInput,
  createStripeClient,
  DEFAULT_STRIPE_TOLERANCE_SECONDS,
  parseStripeSignature,
  Stripe,
  STRIPE_SIGNATURE_HEADER,
  type StripeSignatureFailure,
  type StripeSignatureHeader,
  type VerifiedStripeWebhook,
  verifyStripeWebhook,
} from "./stripe";
export { PaymentsError, type PaymentsErrorReason, toPaymentsError } from "./errors";
export {
  decodeSubscriptionSnapshot,
  EntitlingStatuses,
  isEntitling,
  isTerminal,
  type StoredSubscription,
  type SubscriptionSnapshot,
  type SubscriptionStatus,
  SubscriptionStatuses,
  TerminalStatuses,
} from "./model";
export {
  type BillingEvent,
  type BillingEventType,
  BillingEventTypes,
  decodeBillingEvent,
} from "./events";
export {
  BillingCatalog,
  type BillingCatalogInput,
  type BillingCatalogShape,
  type DerivedEntitlement,
  type DerivedEntitlements,
  deriveEntitlements,
  isPlan,
  makeBillingCatalog,
  type PlanDefinition,
  planForPrices,
  priceForPlan,
  rankOf,
} from "./catalog";
export {
  type ApplySubscriptionInput,
  type ApplySubscriptionResult,
  type BillingCustomer,
  BillingStore,
  BillingStoreError,
  type BillingStoreShape,
  type StoredEntitlement,
} from "./store";
export {
  type CreateCheckoutInput,
  type CreateCustomerInput,
  DEFAULT_MAX_RETRIES,
  DEFAULT_TIMEOUT,
  layerPayments,
  makePayments,
  Payments,
  type PaymentsConfig,
  PaymentsLive,
  type PaymentsShape,
  unconfiguredPayments,
} from "./service";
export {
  BillingConfig,
  type BillingConfigInput,
  BillingConfigLive,
  type BillingConfigShape,
  layerBillingConfig,
  makeBillingConfig,
  makeSessionLimiter,
  MAX_REDIRECT_LENGTH,
  type RedirectFailure,
  resolveRedirect,
  type SessionLimiter,
  type SessionLimiterOptions,
} from "./config";
export {
  Entitlements,
  EntitlementsLive,
  type EntitlementsShape,
  requireEntitlement,
  requirePlan,
} from "./entitlements";
export {
  type BillingOverview,
  billingOverview,
  ensureCustomer,
  openBillingPortal,
  requireBillingManager,
  type StartCheckoutInput,
  startCheckout,
  type SyncResult,
  type SyncSkipReason,
  syncSubscriptionEvent,
} from "./billing";
