import { createClerkClient } from "@clerk/backend";
import { anonymous, type AuthContext } from "./context";

/**
 * Generic auth primitives shared server-side. Product APIs build their GraphQL
 * context from an `AuthContext`; this package resolves that context from an
 * incoming `Request` using Clerk, and exposes Effect helpers for guarding
 * protected operations. It contains no product-specific logic.
 */

export {
  anonymous,
  type AuthContext,
  CurrentUser,
  requireUserId,
  UnauthorizedError,
} from "./context";
export { resolveTenant, resolveUserTenant, withTenant, withUserTenant } from "./tenant";

export interface ResolveOptions {
  readonly secretKey?: string;
  readonly publishableKey?: string;
}

/**
 * Resolve an `AuthContext` from a standard `Request` (used by API routes that
 * receive calls from mobile/web clients). Falls back to anonymous on failure.
 */
export async function resolveAuthFromRequest(
  request: Request,
  options: ResolveOptions = {},
): Promise<AuthContext> {
  const secretKey = options.secretKey ?? process.env.CLERK_SECRET_KEY;
  if (!secretKey) return anonymous;

  try {
    const clerk = createClerkClient({
      secretKey,
      publishableKey: options.publishableKey ?? process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    });
    const requestState = await clerk.authenticateRequest(request);
    const auth = requestState.toAuth();
    return { userId: auth?.userId ?? null, sessionId: auth?.sessionId ?? null };
  } catch {
    return anonymous;
  }
}
