import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Keeps personal data out of Sentry: request bodies, headers, cookies, query strings,
 * the visitor's address, and breadcrumbs, which record clicks and requests.
 */
export const scrubEvent = (event: ErrorEvent): ErrorEvent => {
  const { breadcrumbs: _breadcrumbs, user: _user, request, ...rest } = event;
  if (request === undefined) return rest;
  const { method, url } = request;
  return {
    ...rest,
    request: {
      ...(method === undefined ? {} : { method }),
      ...(url === undefined ? {} : { url: url.split(/[?#]/)[0] ?? "" }),
    },
  };
};
