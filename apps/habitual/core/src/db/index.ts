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
export { createHabit, listHabits, ping } from "./habits";
export { clerkSyncHandler } from "./identity";
export { getOrganization } from "./organizations";
export { toHabit, toUser } from "./mappers";
export {
  type ApiKeyRow,
  apiKeys,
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
  habitScope,
  type NewHabit,
  type NewSmsMessage,
  organizationMemberScope,
  organizationScope,
  smsMessageScope,
} from "./scopes";
export {
  applyStatusEvent,
  getSmsMessage,
  listSmsMessages,
  recordSend,
  type SmsStatusUpdate,
} from "./sms";
