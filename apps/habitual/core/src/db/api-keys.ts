import {
  type ApiKeyRecord,
  ApiKeyStore,
  ApiKeyStoreError,
  type ApiKeyStoreShape,
} from "@repo/auth";
import { provideTenant } from "@repo/db";
import { and, desc, eq, gt, isNull, or, sql } from "@repo/db/orm";
import { Effect, Layer, Option } from "effect";
import { Database, scopedQuery, scopedTransaction, unsafeUnscopedQuery } from "./client";
import { type ApiKeyRow, apiKeys, organizations } from "./schema";
import { apiKeyScope, organizationScope } from "./scopes";

/**
 * Habitual's `ApiKeyStore`. Every operation on an organization's keys runs as
 * that organization's tenant, through the scoped helpers; the organization id is
 * the one `ApiKeyService` took from the verified caller, never from input. The
 * single unscoped read is the hash lookup that *establishes* the tenant.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const toRecord = (row: ApiKeyRow): ApiKeyRecord => ({
  id: row.id,
  orgId: row.tenantId,
  name: row.name,
  prefix: row.prefix,
  lastFour: row.lastFour,
  scopes: row.scopes,
  createdBy: row.createdBy,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  revokedAt: row.revokedAt,
  lastUsedAt: row.lastUsedAt,
});

const asOrg = (orgId: string) => provideTenant({ tenantId: orgId, kind: "org" });

const storeError =
  (operation: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, ApiKeyStoreError, R> =>
    Effect.mapError(effect, (cause) => new ApiKeyStoreError({ operation, cause }));

export const makeApiKeyStore = (database: Layer.Layer<Database>): ApiKeyStoreShape => {
  const run = <A, E>(effect: Effect.Effect<A, E, Database>) => Effect.provide(effect, database);

  return {
    /**
     * The organization row is locked for the duration, so two concurrent creates
     * for one organization serialize on it and cannot both take the last slot.
     */
    insert: (record, { maxActive, now }) =>
      scopedTransaction("apiKey.insert", (tx) =>
        Effect.gen(function* () {
          const org = yield* tx.query(organizationScope, (t) =>
            t.select(isNull(organizations.deletedAt)).for("update"),
          );
          if (org.length === 0) return { _tag: "OrganizationNotFound" as const };

          const active = yield* tx.query(apiKeyScope, (t) =>
            t
              .select(
                and(
                  isNull(apiKeys.revokedAt),
                  or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, now)),
                ),
              )
              .limit(maxActive),
          );
          if (active.length >= maxActive) return { _tag: "LimitReached" as const };

          const inserted = yield* tx.query(apiKeyScope, (t) =>
            t
              .insert({
                name: record.name,
                keyHash: record.keyHash,
                prefix: record.prefix,
                lastFour: record.lastFour,
                scopes: [...record.scopes],
                createdBy: record.createdBy,
                expiresAt: record.expiresAt,
              })
              .returning(),
          );
          const row = inserted[0];
          if (row === undefined) return yield* Effect.dieMessage("api key insert returned no row");
          return { _tag: "Inserted" as const, key: toRecord(row) };
        }),
      ).pipe(asOrg(record.orgId), run, storeError("apiKey.insert")),

    /**
     * Reads the primary, not a replica: a revocation must take effect on the very
     * next request, and replica lag would let a revoked key through.
     */
    findByHash: (keyHash) =>
      unsafeUnscopedQuery(
        "apiKey.findByHash",
        "authentication: a presented key names no tenant until its row is found",
        ({ db }) =>
          db
            .select({
              key: apiKeys,
              orgDeletedAt: organizations.deletedAt,
              orgId: organizations.id,
              plan: organizations.plan,
            })
            .from(apiKeys)
            .leftJoin(organizations, eq(organizations.clerkOrgId, apiKeys.tenantId))
            .where(eq(apiKeys.keyHash, keyHash))
            .limit(1),
      ).pipe(
        Effect.map((rows) =>
          Option.map(Option.fromNullable(rows[0]), (row) => ({
            ...toRecord(row.key),
            keyHash: row.key.keyHash,
            orgActive: row.orgId !== null && row.orgDeletedAt === null,
            plan: row.plan,
          })),
        ),
        run,
        storeError("apiKey.findByHash"),
      ),

    list: (orgId) =>
      scopedQuery("apiKey.list", apiKeyScope, (t) =>
        t.select().orderBy(desc(apiKeys.createdAt)),
      ).pipe(
        Effect.map((rows) => rows.map(toRecord)),
        asOrg(orgId),
        run,
        storeError("apiKey.list"),
      ),

    revoke: (orgId, id, at) =>
      UUID.test(id)
        ? scopedQuery("apiKey.revoke", apiKeyScope, (t) =>
            t
              .update({ revokedAt: sql`coalesce(${apiKeys.revokedAt}, ${at})` }, eq(apiKeys.id, id))
              .returning(),
          ).pipe(
            Effect.map((rows) => Option.map(Option.fromNullable(rows[0]), toRecord)),
            asOrg(orgId),
            run,
            storeError("apiKey.revoke"),
          )
        : Effect.succeed(Option.none()),

    touch: (orgId, id, at) =>
      scopedQuery("apiKey.touch", apiKeyScope, (t) =>
        t.update({ lastUsedAt: at }, eq(apiKeys.id, id)).returning(),
      ).pipe(Effect.asVoid, asOrg(orgId), run, storeError("apiKey.touch")),
  };
};

/** `ApiKeyStore` over the product's database layer. */
export const ApiKeyStoreLive: Layer.Layer<ApiKeyStore, never, Database> = Layer.effect(
  ApiKeyStore,
  Effect.map(Database, (handle) => makeApiKeyStore(Layer.succeed(Database, handle))),
);
