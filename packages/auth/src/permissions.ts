/**
 * Organization roles and permissions.
 *
 * Client-safe and dependency-free: the native app and the web UI import this to
 * decide what to *show*, while the server derives the same values from verified
 * claims to decide what to *allow*. Only the server's answer is authoritative.
 *
 * The vocabulary is generic on purpose — nothing here names a product. A product
 * that needs a finer permission adds it to this tuple, which keeps every role
 * mapping, Pothos scope, GraphQL enum and API key scope in one place.
 */

export const OrgRoles = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof OrgRoles)[number];

export const Permissions = [
  "org:read",
  "org:manage",
  "org:delete",
  "members:read",
  "members:manage",
  "billing:manage",
  "api_keys:manage",
] as const;
export type Permission = (typeof Permissions)[number];

const ALL: ReadonlyArray<Permission> = Permissions;

export const RolePermissions: Readonly<Record<OrgRole, ReadonlyArray<Permission>>> = {
  owner: ALL,
  admin: ALL.filter((permission) => permission !== "org:delete"),
  member: ["org:read", "members:read"],
};

/**
 * Permissions an API key may never carry, whatever its creator holds: a key that
 * could mint keys would outlive its own revocation, and deleting an organization
 * is a decision for a person.
 */
export const NonDelegablePermissions: ReadonlyArray<Permission> = ["api_keys:manage", "org:delete"];

export const ApiKeyScopes: ReadonlyArray<Permission> = ALL.filter(
  (permission) => !NonDelegablePermissions.includes(permission),
);

export const isPermission = (value: unknown): value is Permission =>
  typeof value === "string" && (Permissions as ReadonlyArray<string>).includes(value);

/**
 * Clerk role keys, with and without the `org:` prefix (session token v2 drops it).
 * A role Clerk knows and this map does not (a custom dashboard role) grants
 * nothing by itself; only the permissions on its claim count.
 */
const CLERK_ROLES: Readonly<Record<string, OrgRole>> = {
  "org:owner": "owner",
  owner: "owner",
  "org:admin": "admin",
  admin: "admin",
  "org:member": "member",
  member: "member",
  basic_member: "member",
  "org:basic_member": "member",
};

export const roleFromClerk = (role: string | null | undefined): OrgRole | null =>
  typeof role === "string" && Object.hasOwn(CLERK_ROLES, role) ? (CLERK_ROLES[role] ?? null) : null;

/** Clerk's system permissions, which are spelled differently from custom ones. */
const CLERK_SYSTEM_PERMISSIONS: Readonly<Record<string, Permission>> = {
  "org:sys_profile:manage": "org:manage",
  "org:sys_profile:delete": "org:delete",
  "org:sys_memberships:read": "members:read",
  "org:sys_memberships:manage": "members:manage",
};

/**
 * `org:billing:manage` → `billing:manage`. Anything outside the vocabulary maps
 * to `null` and is dropped, so a tampered or misconfigured claim can only ever
 * name a permission this code already understands.
 */
export const permissionFromClerk = (claim: string): Permission | null => {
  if (Object.hasOwn(CLERK_SYSTEM_PERMISSIONS, claim)) {
    return CLERK_SYSTEM_PERMISSIONS[claim] ?? null;
  }
  if (!claim.startsWith("org:")) return null;
  const local = claim.slice("org:".length);
  return isPermission(local) ? local : null;
};

/** Deduplicated, in vocabulary order, so equal grants compare equal. */
export const normalizePermissions = (values: Iterable<Permission>): ReadonlyArray<Permission> => {
  const set = new Set(values);
  return ALL.filter((permission) => set.has(permission));
};

/** What a member holds: their role's permissions plus any recognised custom claim. */
export const permissionsFor = (
  role: OrgRole | null,
  claimed: ReadonlyArray<string> = [],
): ReadonlyArray<Permission> =>
  normalizePermissions([
    ...(role === null ? [] : RolePermissions[role]),
    ...claimed.map(permissionFromClerk).filter((p): p is Permission => p !== null),
  ]);

/** `billing:manage` → `BILLING_MANAGE`: the GraphQL enum name of a permission. */
export const permissionEnumName = (permission: Permission): string =>
  permission.toUpperCase().replace(/[^A-Z0-9]/g, "_");

export const permissionFromEnumName = (name: string): Permission | null =>
  Permissions.find((permission) => permissionEnumName(permission) === name) ?? null;

/** What each permission lets someone do, in words a person reads in a UI. */
export const PermissionLabels: Readonly<Record<Permission, string>> = {
  "org:read": "View the organization",
  "org:manage": "Edit organization settings",
  "org:delete": "Delete the organization",
  "members:read": "View members",
  "members:manage": "Invite and remove members",
  "billing:manage": "Manage billing",
  "api_keys:manage": "Manage API keys",
};
