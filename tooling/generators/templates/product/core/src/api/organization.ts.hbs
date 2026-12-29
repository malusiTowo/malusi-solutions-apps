import { withOrgTenant } from "@repo/api";
import { getOrganization } from "../db";
import { builder, runEffect } from "./builder";
import { OrganizationType, ViewerType } from "./types";

/**
 * Who the caller is. Public on purpose — an anonymous caller sees an anonymous
 * viewer — and it only ever reflects what the server verified, so a client can
 * check that switching organization took effect.
 */
builder.queryField("viewer", (t) =>
  t.field({
    type: ViewerType,
    resolve: (_parent, _args, ctx) => ctx.auth,
  }),
);

/**
 * The active organization's synced record. `org` scope: signed out is
 * `UNAUTHENTICATED`, signed in with no active organization is `FORBIDDEN`. Null
 * until Clerk's first organization event has been applied.
 */
builder.queryField("organization", (t) =>
  t.withAuth({ org: true }).field({
    type: OrganizationType,
    nullable: true,
    resolve: async (_parent, _args, ctx) =>
      (await runEffect(ctx, withOrgTenant(getOrganization()))) ?? null,
  }),
);
