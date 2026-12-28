import {
  type ApiKeyService,
  ApiKeyServiceLive,
  type AuthConfig,
  AuthConfigLive,
  type Authenticator,
  AuthenticatorWithApiKeysLive,
} from "@repo/auth";
import {
  type BillingCatalog,
  type BillingConfig,
  BillingConfigLive,
  type BillingStore,
  type Entitlements,
  EntitlementsLive,
  type Payments,
  PaymentsLive,
} from "@repo/payments";
import { SentLive, type SmsProvider } from "@repo/sms";
import type { WebhookLedger } from "@repo/webhooks";
import { Layer, ManagedRuntime } from "effect";
import { BillingCatalogLive } from "../billing";
import {
  ApiKeyStoreLive,
  BillingStoreLive,
  type Database,
  DatabaseLive,
  WebhookLedgerLive,
} from "../db";

/**
 * Habitual's service environment. `AppEnv` is the set of Effect services the app
 * runtime provides. Add services here (e.g. the AI engine) as features land, and
 * every resolver gets them for free.
 *
 * This module is deliberately separate from `./builder` and `./schema`: building the
 * schema must never construct a runtime, so that `scripts/schema.ts` can emit
 * `schema.graphql` on a box with no environment at all.
 */
export type AppEnv =
  | Database
  | SmsProvider
  | AuthConfig
  | Authenticator
  | ApiKeyService
  | Payments
  | BillingStore
  | BillingCatalog
  | BillingConfig
  | Entitlements
  | WebhookLedger;

/**
 * The app layer over a given database and auth config — production passes the
 * env-reading layers, tests pass PGlite and an explicit config (and, for billing,
 * a fake `Payments` and an explicit `BillingConfig`).
 *
 * `mergeAll` builds every branch the first time the runtime is used, so each
 * layer must be constructible without its credentials — `SentLive` defers a
 * missing key to the first send, `PaymentsLive` to the first billing call, and
 * `AuthConfigLive` treats every Clerk variable as optional, rather than failing
 * here and taking down unrelated resolvers.
 */
export const makeAppLayer = (layers: {
  readonly database: Layer.Layer<Database>;
  readonly authConfig: Layer.Layer<AuthConfig>;
  readonly payments?: Layer.Layer<Payments>;
  readonly billingConfig?: Layer.Layer<BillingConfig>;
  readonly billingCatalog?: Layer.Layer<BillingCatalog>;
}): Layer.Layer<AppEnv> => {
  const apiKeys = ApiKeyServiceLive().pipe(
    Layer.provide(
      Layer.mergeAll(ApiKeyStoreLive.pipe(Layer.provide(layers.database)), layers.authConfig),
    ),
  );
  const auth = AuthenticatorWithApiKeysLive.pipe(
    Layer.provideMerge(apiKeys),
    Layer.provideMerge(layers.authConfig),
  );
  const billing = EntitlementsLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        BillingStoreLive.pipe(Layer.provide(layers.database)),
        layers.billingCatalog ?? BillingCatalogLive,
      ),
    ),
  );
  return Layer.mergeAll(
    layers.database,
    SentLive,
    auth,
    billing,
    layers.payments ?? PaymentsLive,
    layers.billingConfig ?? BillingConfigLive,
    WebhookLedgerLive.pipe(Layer.provide(layers.database)),
  );
};

export const AppLive: Layer.Layer<AppEnv> = makeAppLayer({
  database: DatabaseLive,
  authConfig: AuthConfigLive,
});

/** Singleton runtime reused across serverless invocations. */
export const runtime = ManagedRuntime.make(AppLive);
