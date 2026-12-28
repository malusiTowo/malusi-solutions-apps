import { createAuthMiddleware } from "@repo/auth/next/middleware";
import { env } from "~/env";

/**
 * Pages are protected once Clerk is configured; the landing page stays public.
 * Sign-in/up, webhooks and `/api/graphql` are always public — the API authorizes
 * every field itself. Without keys this passes everything through, as before.
 */
export default createAuthMiddleware({
  enabled: !!env.CLERK_SECRET_KEY && !!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  publicRoutes: ["/"],
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api)(.*)"],
};
