import { ApiKeyEnvironments, ApiKeyService, Permissions } from "@repo/auth";
import { Clock, Effect, Option, Redacted, Schema } from "effect";
import { builder, decodeInput, runEffect } from "./builder";
import {
  ApiKeyEnvironmentEnum,
  ApiKeyType,
  CreateApiKeyPayloadType,
  PermissionEnum,
} from "./types";

/**
 * Organization API keys. Every field needs `api_keys:manage` in the active
 * organization (owners and admins), and `ApiKeyService` re-checks it, so the
 * scope is UX and the service is the authority. The organization is always the
 * caller's verified one — no field takes an organization argument.
 */

export const MAX_API_KEY_LIFETIME_DAYS = 365;

const CreateApiKeyInput = builder.inputType("CreateApiKeyInput", {
  fields: (t) => ({
    name: t.string({ required: true }),
    scopes: t.field({ type: [PermissionEnum], required: true }),
    environment: t.field({ type: ApiKeyEnvironmentEnum }),
    expiresInDays: t.int({
      description: `1–${MAX_API_KEY_LIFETIME_DAYS}; omit for a key that never expires.`,
    }),
  }),
});

const CreateApiKeySchema = Schema.Struct({
  name: Schema.String,
  scopes: Schema.Array(Schema.Literal(...Permissions)),
  environment: Schema.optional(Schema.NullOr(Schema.Literal(...ApiKeyEnvironments))),
  expiresInDays: Schema.optional(
    Schema.NullOr(Schema.Number.pipe(Schema.int(), Schema.between(1, MAX_API_KEY_LIFETIME_DAYS))),
  ),
});

type CreateApiKeyPayload = typeof CreateApiKeySchema.Type;
const _createApiKeyShapesAgree: (
  input: typeof CreateApiKeyInput.$inferInput,
) => CreateApiKeyPayload = (input) => input;

const parseCreateApiKey = decodeInput(CreateApiKeySchema);
const parseKeyId = decodeInput(Schema.UUID);

const DAY_MS = 24 * 60 * 60 * 1000;

builder.queryField("apiKeys", (t) =>
  t.withAuth({ permission: "api_keys:manage" }).field({
    type: [ApiKeyType],
    resolve: (_parent, _args, ctx) =>
      runEffect(
        ctx,
        Effect.flatMap(ApiKeyService, (keys) => keys.list()),
      ),
  }),
);

builder.mutationField("createApiKey", (t) =>
  t.withAuth({ permission: "api_keys:manage" }).field({
    type: CreateApiKeyPayloadType,
    description: "Create a key. The response is the only time its secret is ever returned.",
    args: { input: t.arg({ type: CreateApiKeyInput, required: true }) },
    resolve: (_parent, args, ctx) => {
      const input = parseCreateApiKey(args.input);
      const environment = input.environment ?? "live";
      return runEffect(
        ctx,
        Effect.gen(function* () {
          const keys = yield* ApiKeyService;
          const now = yield* Clock.currentTimeMillis;
          const created = yield* keys.create({
            name: input.name,
            scopes: input.scopes,
            environment,
            expiresAt:
              input.expiresInDays == null ? null : new Date(now + input.expiresInDays * DAY_MS),
          });
          return {
            apiKey: created.key,
            secret: Redacted.value(created.secret),
            environment,
          };
        }),
      );
    },
  }),
);

builder.mutationField("revokeApiKey", (t) =>
  t.withAuth({ permission: "api_keys:manage" }).field({
    type: ApiKeyType,
    nullable: true,
    description: "Revoke a key. Null when no key with that id belongs to the active organization.",
    args: { id: t.arg.id({ required: true }) },
    resolve: async (_parent, args, ctx) => {
      const id = parseKeyId(String(args.id));
      const revoked = await runEffect(
        ctx,
        Effect.flatMap(ApiKeyService, (keys) => keys.revoke(id)),
      );
      return Option.getOrNull(revoked);
    },
  }),
);
