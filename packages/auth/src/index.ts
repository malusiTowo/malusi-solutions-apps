/**
 * Generic auth primitives shared server-side. Product APIs build their GraphQL
 * context from an `AuthContext`; this package resolves that context from an
 * incoming `Request` (a Clerk session or an organization API key), and exposes
 * Effect guards for protected operations. It contains no product-specific logic
 * and no tables: products supply an `ApiKeyStore` and a `ClerkSyncHandler`.
 *
 * Client-safe subpaths: `@repo/auth/permissions`, `@repo/auth/flows`,
 * `@repo/auth/redirect`, `@repo/auth/next`, `@repo/auth/expo`.
 * SDK-free server subpath: `@repo/auth/webhook`.
 */

export {
  type Actor,
  anonymous,
  apiKeyAuth,
  type ApiKeyAuthInput,
  type AuthContext,
  type AuthMethod,
  CurrentUser,
  ForbiddenError,
  hasPermission,
  type OrgContext,
  requireOrg,
  requirePermission,
  requireUserId,
  sessionAuth,
  type SessionAuthInput,
  UnauthorizedError,
} from "./context";
export {
  ApiKeyScopes,
  isPermission,
  NonDelegablePermissions,
  type OrgRole,
  OrgRoles,
  type Permission,
  permissionEnumName,
  permissionFromEnumName,
  PermissionLabels,
  Permissions,
  permissionsFor,
  RolePermissions,
  roleFromClerk,
} from "./permissions";
export {
  resolveOrgTenant,
  resolveTenant,
  resolveUserTenant,
  withOrgTenant,
  withTenant,
  withUserTenant,
} from "./tenant";
export {
  AuthConfig,
  type AuthConfigInput,
  AuthConfigLive,
  type AuthConfigShape,
  authConfigFromEnv,
  layerAuthConfig,
  makeAuthConfig,
} from "./config";
export {
  Authenticator,
  AuthenticatorLive,
  type AuthenticatorShape,
  AuthenticatorWithApiKeysLive,
  makeAuthenticator,
  resolveAuthFromRequest,
  verificationFailures,
} from "./authenticator";
export { type Credentials, readCredentials } from "./credentials";
export { fromClerkSession } from "./session";
export {
  ApiKeyError,
  type ApiKeyErrorReason,
  type ApiKeyLookup,
  type ApiKeyRecord,
  type ApiKeyRejection,
  ApiKeyService,
  ApiKeyServiceLive,
  type ApiKeyServiceOptions,
  type ApiKeyServiceShape,
  ApiKeyStore,
  ApiKeyStoreError,
  type ApiKeyStoreShape,
  type CreateApiKeyInput,
  type CreatedApiKey,
  DEFAULT_MAX_ACTIVE_KEYS,
  effectiveScopes,
  type InsertApiKeyResult,
  MAX_API_KEY_NAME_LENGTH,
  makeApiKeyService,
  type NewApiKeyRecord,
  validateScopes,
} from "./api-keys";
export {
  API_KEY_PREFIX,
  type ApiKeyEnvironment,
  ApiKeyEnvironments,
  generateApiKey,
  hashApiKey,
  maskApiKey,
  parseApiKey,
} from "./api-key-format";
export { safeRedirectPath } from "./redirect";
