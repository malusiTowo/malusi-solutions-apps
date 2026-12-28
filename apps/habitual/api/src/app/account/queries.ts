import { Schema } from "effect";

/** The documents and response shapes the account page sends and expects. */

const Nullable = Schema.NullOr(Schema.String);

export const Viewer = Schema.Struct({
  authMethod: Schema.Literal("session", "api_key", "anonymous"),
  userId: Nullable,
  orgId: Nullable,
  orgRole: Schema.NullOr(Schema.Literal("owner", "admin", "member")),
  permissions: Schema.Array(Schema.String),
});
export type Viewer = typeof Viewer.Type;

export const Organization = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  plan: Schema.String,
});

export const SessionData = Schema.Struct({ viewer: Viewer });
export const VIEWER = /* GraphQL */ `
  query AccountViewer {
    viewer {
      authMethod
      userId
      orgId
      orgRole
      permissions
    }
  }
`;

export const OrganizationData = Schema.Struct({ organization: Schema.NullOr(Organization) });
export const ORGANIZATION = /* GraphQL */ `
  query AccountOrganization {
    organization {
      id
      name
      plan
    }
  }
`;

export const ApiKey = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  masked: Schema.String,
  scopes: Schema.Array(Schema.String),
  createdAt: Schema.String,
  expiresAt: Nullable,
  revokedAt: Nullable,
  lastUsedAt: Nullable,
});
export type ApiKey = typeof ApiKey.Type;

const API_KEY_FIELDS = "id name masked scopes createdAt expiresAt revokedAt lastUsedAt";

export const ApiKeysData = Schema.Struct({ apiKeys: Schema.Array(ApiKey) });
export const API_KEYS = /* GraphQL */ `
  query AccountApiKeys {
    apiKeys { ${API_KEY_FIELDS} }
  }
`;

export const CreateApiKeyData = Schema.Struct({
  createApiKey: Schema.Struct({ secret: Schema.String, apiKey: ApiKey }),
});
export const CREATE_API_KEY = /* GraphQL */ `
  mutation AccountCreateApiKey($input: CreateApiKeyInput!) {
    createApiKey(input: $input) {
      secret
      apiKey { ${API_KEY_FIELDS} }
    }
  }
`;

export const RevokeApiKeyData = Schema.Struct({ revokeApiKey: Schema.NullOr(ApiKey) });
export const REVOKE_API_KEY = /* GraphQL */ `
  mutation AccountRevokeApiKey($id: ID!) {
    revokeApiKey(id: $id) { ${API_KEY_FIELDS} }
  }
`;
