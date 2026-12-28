/**
 * Server-only barrel. Everything reachable from here pulls in `drizzle-orm`, so it
 * is exposed as `@habitual/core/db` and never re-exported from the root barrel or
 * from `@habitual/core/models`.
 */
export {
  Database,
  DatabaseLive,
  type HabitualSchema,
  scopedQuery,
  scopedTransaction,
  unsafeUnscopedQuery,
  unsafeUnscopedTransaction,
} from "./client";
export { ApiKeyStoreLive, makeApiKeyStore } from "./api-keys";
export { BillingStoreLive, makeBillingStore } from "./billing";
export { WebhookLedgerLive } from "./webhooks";
export { createHabit, listHabits, ping } from "./habits";
export { clerkSyncHandler } from "./identity";
export { getOrganization } from "./organizations";
export { toHabit, toUser } from "./mappers";
export {
  type ApiKeyRow,
  apiKeys,
  billingCustomers,
  type EntitlementRow,
  entitlements,
  type SubscriptionRow,
  subscriptions,
  webhookEvents,
  habitColor,
  habits,
  type HabitRow,
  type NewHabitRow,
  type NewSmsMessageRow,
  type NewUserRow,
  type OrganizationMemberRow,
  organizationMembers,
  type OrganizationRow,
  organizations,
  smsDirection,
  SmsDirections,
  smsMessages,
  type SmsMessageRow,
  smsStatus,
  users,
  type UserRow,
} from "./schema";
export {
  apiKeyScope,
  billingCustomerScope,
  entitlementScope,
  habitScope,
  type NewHabit,
  type NewSmsMessage,
  organizationMemberScope,
  organizationScope,
  smsMessageScope,
  subscriptionScope,
} from "./scopes";
export {
  applyStatusEvent,
  getSmsMessage,
  listSmsMessages,
  recordSend,
  type SmsStatusUpdate,
} from "./sms";
