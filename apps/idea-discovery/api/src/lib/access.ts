/**
 * Access policy for the dashboard and its API, as pure functions so the rules can be
 * tested without Clerk or Next.
 *
 * - `dev-local`: explicit opt-in (`IDEA_DISCOVERY_DEV_LOCAL_MODE=1`) and never when
 *   NODE_ENV is "production". `next build` and `next start` always run as production,
 *   so a deployed build cannot be opened this way whatever its env says.
 * - `clerk`: a signed-in Clerk user whose id is in `IDEA_DISCOVERY_ALLOWED_USER_IDS`.
 *   An empty allow-list denies everyone.
 * - `unconfigured`: neither — everything is locked.
 */

export const DEV_LOCAL_OWNER_ID = "dev-local";

export interface AccessConfig {
  readonly nodeEnv: string | undefined;
  readonly devLocalMode: string | undefined;
  readonly clerkConfigured: boolean;
}

export type AccessMode = "dev-local" | "clerk" | "unconfigured";

export const devLocalAllowed = (config: AccessConfig): boolean =>
  config.nodeEnv !== "production" && config.devLocalMode === "1";

export const accessMode = (config: AccessConfig): AccessMode =>
  devLocalAllowed(config) ? "dev-local" : config.clerkConfigured ? "clerk" : "unconfigured";

export const parseAllowList = (raw: string | undefined): ReadonlySet<string> =>
  new Set(
    (raw ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );

export type Authorization =
  | { readonly ok: true; readonly ownerId: string }
  | {
      readonly ok: false;
      readonly status: 401 | 403;
      readonly code: "UNAUTHENTICATED" | "FORBIDDEN";
    };

export const authorize = (
  userId: string | null | undefined,
  allowList: ReadonlySet<string>,
): Authorization => {
  if (!userId) return { ok: false, status: 401, code: "UNAUTHENTICATED" };
  if (!allowList.has(userId)) return { ok: false, status: 403, code: "FORBIDDEN" };
  return { ok: true, ownerId: userId };
};
