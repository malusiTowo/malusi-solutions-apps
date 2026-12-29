import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Keeps personal data out of Sentry: headers, cookies, bodies, query strings, the
 * visitor's address, and breadcrumbs, which record clicks and requests.
 */
export const scrubEvent = (event: ErrorEvent): ErrorEvent => {
  const { breadcrumbs: _breadcrumbs, user: _user, request, ...rest } = event;
  if (request?.url === undefined) return rest;
  return { ...rest, request: { url: request.url.split(/[?#]/, 1)[0] ?? "" } };
};
