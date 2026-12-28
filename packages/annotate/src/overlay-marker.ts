/**
 * Marks the overlay's root element (web) and root view (native). It is rendered at
 * runtime, so no minifier strips it, and only the overlays import this module — which
 * makes it proof of overlay code when `scripts/check-production-bundles.ts` finds it in
 * production output.
 */
export const OVERLAY_MARKER = "repo-annotate-overlay";
