import { defineEvents } from "@repo/analytics";

/** Everything the site counts, and only after a visitor agrees. Paths are public pages. */
export const siteEvents = defineEvents<{ page_viewed: { readonly path: string } }>();

export type SiteEvents = typeof siteEvents;
