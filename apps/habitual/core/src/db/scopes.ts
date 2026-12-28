import { type ScopeInsert, tenantScope } from "@repo/db";
import {
  apiKeys,
  billingCustomers,
  entitlements,
  habits,
  organizationMembers,
  organizations,
  smsMessages,
  subscriptions,
} from "./schema";

/**
 * Habitual's tenant-owned tables. Both predate the `tenant_id` convention and are
 * keyed by the owner's Clerk user id in `user_id`, so they name that column. Every
 * row belongs to a user, never an org: switching organization must not change
 * whose habits or messages are read, which is why resolvers wrap these queries in
 * `withUserTenant` rather than `withTenant`.
 */
export const habitScope = tenantScope(habits, { column: "userId", kind: "user" });

/**
 * `user_id` is null on inbound rows with no matched user and on rows a delivery
 * webhook wrote before the send recorded its owner. The scope's predicate never
 * matches null, so neither is visible to any user; only the send path may claim
 * the latter (`claimUnowned` in `recordSend`).
 */
export const smsMessageScope = tenantScope(smsMessages, { column: "userId", kind: "user" });

export type NewHabit = ScopeInsert<typeof habitScope>;
export type NewSmsMessage = ScopeInsert<typeof smsMessageScope>;

/**
 * Organization-owned tables. Each is keyed by the Clerk org id, so a scoped query
 * run as `{ kind: "org" }` sees only the active organization's rows — and a user
 * tenant can never read them at all.
 */
export const organizationScope = tenantScope(organizations, { column: "clerkOrgId", kind: "org" });
export const organizationMemberScope = tenantScope(organizationMembers, {
  column: "tenantId",
  kind: "org",
});
export const apiKeyScope = tenantScope(apiKeys, { column: "tenantId", kind: "org" });

/**
 * Billing tables, keyed by `@repo/payments`' tenant: either kind can be billed,
 * so each carries `tenant_kind` and a user id can never address an org's rows.
 */
const billed = { column: "tenantId", kind: ["user", "org"], kindColumn: "tenantKind" } as const;
export const billingCustomerScope = tenantScope(billingCustomers, billed);
export const subscriptionScope = tenantScope(subscriptions, billed);
export const entitlementScope = tenantScope(entitlements, billed);
