import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { type NextMiddleware, NextResponse } from "next/server";

/**
 * Route protection for a product's `middleware.ts`.
 *
 * Pages are protected by default. Sign-in/up stay public, and so do webhooks
 * (authenticated by signature) and `/api/graphql` (authenticated per field by
 * scopes and guards, and reachable with an API key). Protection here is a UX
 * redirect; it is never what authorizes data access.
 */

export const ALWAYS_PUBLIC_ROUTES: ReadonlyArray<string> = [
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhooks(.*)",
  "/api/graphql(.*)",
];

export interface AuthMiddlewareOptions {
  /** False when Clerk keys are absent: every route passes through, as before auth shipped. */
  readonly enabled: boolean;
  /** Extra public routes, as `createRouteMatcher` patterns (e.g. the landing page, `"/"`). */
  readonly publicRoutes?: ReadonlyArray<string>;
  readonly signInUrl?: string;
  readonly signUpUrl?: string;
}

export const createAuthMiddleware = (options: AuthMiddlewareOptions): NextMiddleware => {
  if (!options.enabled) return () => NextResponse.next();
  const isPublic = createRouteMatcher([...ALWAYS_PUBLIC_ROUTES, ...(options.publicRoutes ?? [])]);
  return clerkMiddleware(
    async (auth, request) => {
      if (!isPublic(request)) await auth.protect();
    },
    { signInUrl: options.signInUrl ?? "/sign-in", signUpUrl: options.signUpUrl ?? "/sign-up" },
  );
};
