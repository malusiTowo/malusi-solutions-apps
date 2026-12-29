/**
 * Which paths the auth middleware leaves public. Pure and dependency-free, so the
 * rule is unit-tested rather than inferred from a route-matcher's pattern syntax.
 *
 * A pattern is either an exact path (`"/"`, `"/pricing"`) or a subtree
 * (`"/sign-in/*"`), which matches the path itself and anything below it — never a
 * sibling that merely shares the prefix, so `/sign-in-admin` and
 * `/api/graphql-admin` stay protected. Matching is case-sensitive and runs on the
 * already-normalized `URL` pathname, so anything that does not match exactly is
 * protected: it fails closed.
 */

export const ALWAYS_PUBLIC_ROUTES: ReadonlyArray<string> = [
  "/sign-in/*",
  "/sign-up/*",
  "/api/webhooks/*",
  "/api/graphql/*",
];

const trimTrailingSlash = (path: string): string =>
  path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;

export const matchesRoute = (pathname: string, pattern: string): boolean => {
  const path = trimTrailingSlash(pathname);
  if (pattern.endsWith("/*")) {
    const root = trimTrailingSlash(pattern.slice(0, -2)) || "/";
    return root === "/" ? path.startsWith("/") : path === root || path.startsWith(`${root}/`);
  }
  return path === trimTrailingSlash(pattern);
};

export const isPublicPath = (pathname: string, publicRoutes: ReadonlyArray<string> = []): boolean =>
  [...ALWAYS_PUBLIC_ROUTES, ...publicRoutes].some((pattern) => matchesRoute(pathname, pattern));
