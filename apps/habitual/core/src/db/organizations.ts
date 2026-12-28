import type { CurrentTenant, DbError, TenantError } from "@repo/db";
import { isNull } from "@repo/db/orm";
import { Effect } from "effect";
import { type Database, scopedQuery } from "./client";
import { type OrganizationRow, organizations } from "./schema";
import { organizationScope } from "./scopes";

/** The current org tenant's synced record, or undefined before the first Clerk event (or after deletion). */
export const getOrganization = (): Effect.Effect<
  OrganizationRow | undefined,
  DbError | TenantError,
  Database | CurrentTenant
> =>
  scopedQuery("organization.get", organizationScope, (t) =>
    t.select(isNull(organizations.deletedAt)).limit(1),
  ).pipe(Effect.map((rows) => rows[0]));
