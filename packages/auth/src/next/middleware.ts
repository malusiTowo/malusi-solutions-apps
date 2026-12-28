import { clerkMiddleware } from "@clerk/nextjs/server";
import { type NextMiddleware, NextResponse } from "next/server";
import { isPublicPath } from "./routes";

/**
 * Route protection for a product's `middleware.ts`.
 *
 * Pages are protected by default. Sign-in/up stay public, and so do webhooks
 * (authenticated by signature) and `/api/graphql` (authenticated per field by
 * scopes and guards, and reachable with an API key). Protection here is a UX
 * redirect; it is never what authorizes data access.
 */

export { ALWAYS_PUBLIC_ROUTES, isPublicPath, matchesRoute } from "./routes";

export interface AuthMiddlewareOptions {
  /** False when Clerk keys are absent: every route passes through, as before auth shipped. */
  readonly enabled: boolean;
  /**
   * Extra public routes: exact paths (`"/"`) or subtrees (`"/docs/*"`). See
   * `isPublicPath` for the matching rule.
   */
  readonly publicRoutes?: ReadonlyArray<string>;
  readonly signInUrl?: string;
  readonly signUpUrl?: string;
}

export const createAuthMiddleware = (options: AuthMiddlewareOptions): NextMiddleware => {
  if (!options.enabled) return () => NextResponse.next();
  return clerkMiddleware(
    async (auth, request) => {
      if (!isPublicPath(request.nextUrl.pathname, options.publicRoutes)) await auth.protect();
    },
    { signInUrl: options.signInUrl ?? "/sign-in", signUpUrl: options.signUpUrl ?? "/sign-up" },
  );
};
