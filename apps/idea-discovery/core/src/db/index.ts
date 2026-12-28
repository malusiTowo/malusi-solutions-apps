/**
 * Server-only barrel. Everything reachable from here pulls in `drizzle-orm`, so it
 * is exposed as `@idea-discovery/core/db` and never re-exported from the root barrel or
 * from `@idea-discovery/core/models`.
 */
export {
  Database,
  DatabaseLive,
  type IdeaDiscoverySchema,
  query,
  transaction,
  transactionPromise,
} from "./client";
export { type ItemRow, items, type NewItemRow } from "./schema";
