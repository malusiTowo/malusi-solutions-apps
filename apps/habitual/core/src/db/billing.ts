import {
  type ApplySubscriptionResult,
  type BillingCustomer,
  BillingStore,
  BillingStoreError,
  type BillingStoreShape,
  type StoredEntitlement,
  type StoredSubscription,
  TerminalStatuses,
} from "@repo/payments";
import { DbError, provideTenant, type Tenant } from "@repo/db";
import { and, eq, inArray, not, sql } from "@repo/db/orm";
import { Effect, Layer, Option } from "effect";
import { Database, scopedQuery, unsafeUnscopedQuery, unsafeUnscopedTransaction } from "./client";
import {
  billingCustomers,
  type EntitlementRow,
  entitlements,
  organizations,
  type SubscriptionRow,
  subscriptions,
} from "./schema";
import { billingCustomerScope, entitlementScope, subscriptionScope } from "./scopes";

/**
 * Habitual's `BillingStore`. Reads and customer links run as the tenant through
 * the scoped helpers. The two unscoped paths are the webhook's: resolving a
 * Stripe customer to the tenant it was linked to, and applying a subscription
 * change — a signed system write for whichever tenant that mapping names.
 */

const JUSTIFICATION =
  "Stripe webhook: signed system sync, tenant resolved from billing_customers, not a request";

const toSubscription = (row: SubscriptionRow): StoredSubscription => ({
  subscriptionId: row.stripeSubscriptionId,
  customerId: row.stripeCustomerId,
  status: row.status,
  priceIds: row.priceIds,
  currentPeriodEnd: row.currentPeriodEnd,
  cancelAtPeriodEnd: row.cancelAtPeriodEnd,
  plan: row.plan,
  priceId: row.priceId,
  lastEventAt: row.lastEventAt,
});

const toEntitlement = (row: EntitlementRow): StoredEntitlement => ({
  feature: row.feature,
  sourceSubscriptionId: row.sourceSubscriptionId,
  active: row.active,
  expiresAt: row.expiresAt,
});

const storeError =
  (operation: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, BillingStoreError, R> =>
    Effect.mapError(effect, (cause) => new BillingStoreError({ operation, cause }));

const findCustomer = (tenant: Tenant) =>
  scopedQuery("billing.findCustomer", billingCustomerScope, (t) => t.select().limit(1)).pipe(
    Effect.map((rows) =>
      Option.map(Option.fromNullable(rows[0]), (row): BillingCustomer => ({
        tenant,
        stripeCustomerId: row.stripeCustomerId,
      })),
    ),
    provideTenant(tenant),
  );

export const makeBillingStore = (database: Layer.Layer<Database>): BillingStoreShape => {
  const run = <A, E>(effect: Effect.Effect<A, E, Database>) => Effect.provide(effect, database);

  return {
    findCustomer: (tenant) => findCustomer(tenant).pipe(run, storeError("billing.findCustomer")),

    linkCustomer: (tenant, stripeCustomerId) =>
      Effect.gen(function* () {
        yield* scopedQuery("billing.linkCustomer", billingCustomerScope, (t) =>
          t.insert({ stripeCustomerId }).onConflictDoNothing(),
        ).pipe(provideTenant(tenant));
        const linked = yield* findCustomer(tenant);
        if (Option.isNone(linked)) {
          // The customer id is already another tenant's. Ids are minted per
          // tenant, so this is a bug or tampering, and must not be papered over.
          return yield* DbError.notFound("billing.linkCustomer");
        }
        return linked.value;
      }).pipe(run, storeError("billing.linkCustomer")),

    findTenantByCustomer: (stripeCustomerId) =>
      unsafeUnscopedQuery("billing.findTenantByCustomer", JUSTIFICATION, ({ db }) =>
        db
          .select({ tenantId: billingCustomers.tenantId, kind: billingCustomers.tenantKind })
          .from(billingCustomers)
          .where(eq(billingCustomers.stripeCustomerId, stripeCustomerId))
          .limit(1),
      ).pipe(
        Effect.map((rows) =>
          Option.map(Option.fromNullable(rows[0]), (row): Tenant => ({ ...row })),
        ),
        run,
        storeError("billing.findTenantByCustomer"),
      ),

    applySubscription: (input) =>
      unsafeUnscopedTransaction("billing.applySubscription", JUSTIFICATION, (tx) =>
        Effect.tryPromise({
          try: async (): Promise<ApplySubscriptionResult> => {
            const { tenant, snapshot } = input;
            const ownedByTenant = and(
              eq(subscriptions.tenantId, tenant.tenantId),
              eq(subscriptions.tenantKind, tenant.kind),
            );
            // Serialize every billing write for one tenant, so two subscriptions
            // syncing at once cannot each derive entitlements without the other.
            await tx.execute(
              sql`select pg_advisory_xact_lock(hashtextextended(${`billing:${tenant.kind}:${tenant.tenantId}`}, 0))`,
            );

            const newer = input.allowEqual
              ? sql`${subscriptions.lastEventAt} <= excluded.last_event_at`
              : sql`${subscriptions.lastEventAt} < excluded.last_event_at`;
            const applied = await tx
              .insert(subscriptions)
              .values({
                tenantId: tenant.tenantId,
                tenantKind: tenant.kind,
                stripeSubscriptionId: snapshot.subscriptionId,
                stripeCustomerId: snapshot.customerId,
                status: snapshot.status,
                priceId: input.priceId,
                priceIds: [...snapshot.priceIds],
                plan: input.plan,
                currentPeriodEnd: snapshot.currentPeriodEnd,
                cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd,
                lastEventAt: input.observedAt,
              })
              .onConflictDoUpdate({
                target: subscriptions.stripeSubscriptionId,
                set: {
                  stripeCustomerId: sql`excluded.stripe_customer_id`,
                  status: sql`excluded.status`,
                  priceId: sql`excluded.price_id`,
                  priceIds: sql`excluded.price_ids`,
                  plan: sql`excluded.plan`,
                  currentPeriodEnd: sql`excluded.current_period_end`,
                  cancelAtPeriodEnd: sql`excluded.cancel_at_period_end`,
                  lastEventAt: sql`excluded.last_event_at`,
                  updatedAt: sql`now()`,
                },
                // Forward only, never out of a terminal status, never to another tenant.
                setWhere: and(
                  newer,
                  not(inArray(subscriptions.status, [...TerminalStatuses])),
                  sql`${subscriptions.tenantId} = excluded.tenant_id`,
                  sql`${subscriptions.tenantKind} = excluded.tenant_kind`,
                ),
              })
              .returning({ id: subscriptions.id });

            if (applied.length === 0) {
              const [current] = await tx
                .select()
                .from(subscriptions)
                .where(eq(subscriptions.stripeSubscriptionId, snapshot.subscriptionId))
                .limit(1);
              if (current === undefined) throw new Error("stale subscription row vanished");
              return { _tag: "Stale", current: toSubscription(current) };
            }

            const rows = await tx.select().from(subscriptions).where(ownedByTenant);
            const derived = input.derive(rows.map(toSubscription));
            const features = derived.entitlements.map((entitlement) => entitlement.feature);

            const ownedEntitlements = and(
              eq(entitlements.tenantId, tenant.tenantId),
              eq(entitlements.tenantKind, tenant.kind),
            );
            await tx
              .update(entitlements)
              .set({ active: false, updatedAt: sql`now()` })
              .where(
                features.length === 0
                  ? ownedEntitlements
                  : and(ownedEntitlements, not(inArray(entitlements.feature, features))),
              );
            for (const entitlement of derived.entitlements) {
              await tx
                .insert(entitlements)
                .values({
                  tenantId: tenant.tenantId,
                  tenantKind: tenant.kind,
                  feature: entitlement.feature,
                  sourceSubscriptionId: entitlement.sourceSubscriptionId,
                  active: true,
                  expiresAt: entitlement.expiresAt,
                })
                .onConflictDoUpdate({
                  target: [entitlements.tenantId, entitlements.tenantKind, entitlements.feature],
                  set: {
                    sourceSubscriptionId: sql`excluded.source_subscription_id`,
                    active: true,
                    expiresAt: sql`excluded.expires_at`,
                    updatedAt: sql`now()`,
                  },
                });
            }

            // `organizations.plan` mirrors billing for the org's API keys and UI.
            // It is derived here, in the same transaction, and nowhere else.
            if (tenant.kind === "org") {
              await tx
                .update(organizations)
                .set({ plan: derived.plan })
                .where(eq(organizations.clerkOrgId, tenant.tenantId));
            }
            return { _tag: "Applied", derived };
          },
          catch: (cause) => DbError.fromCause("billing.applySubscription", cause),
        }),
      ).pipe(run, storeError("billing.applySubscription")),

    listSubscriptions: (tenant) =>
      scopedQuery("billing.listSubscriptions", subscriptionScope, (t) => t.select()).pipe(
        Effect.map((rows) => rows.map(toSubscription)),
        provideTenant(tenant),
        run,
        storeError("billing.listSubscriptions"),
      ),

    listEntitlements: (tenant) =>
      scopedQuery("billing.listEntitlements", entitlementScope, (t) => t.select()).pipe(
        Effect.map((rows) => rows.map(toEntitlement)),
        provideTenant(tenant),
        run,
        storeError("billing.listEntitlements"),
      ),
  };
};

/** `BillingStore` over the product's database layer. */
export const BillingStoreLive: Layer.Layer<BillingStore, never, Database> = Layer.effect(
  BillingStore,
  Effect.map(Database, (handle) => makeBillingStore(Layer.succeed(Database, handle))),
);
