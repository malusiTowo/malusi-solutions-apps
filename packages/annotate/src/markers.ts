/**
 * Strings that only exist in dev-only annotate code. They are rendered or written at
 * runtime (an attribute value, a lock-file header), so a minifier cannot strip them, and
 * `scripts/check-production-bundles.ts` fails the build if one reaches production output.
 */

/** Marks the overlay's root element (web) and root view (native). */
export const OVERLAY_MARKER = "repo-annotate-overlay";

/** Written into the store's lock file, so it only exists in the server-side store. */
export const STORE_MARKER = "repo-annotate-store";

/** The attribute the dev transforms stamp on JSX elements. */
export const SOURCE_ATTRIBUTE = "data-source";

/** Default route the overlays talk to. */
export const DEFAULT_ENDPOINT_PATH = "/api/dev/annotations";
