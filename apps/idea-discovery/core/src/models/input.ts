import { Schema } from "effect";
import { DismissReasons } from "./discovery";

/**
 * Inputs from the dashboard, decoded with Effect Schema before anything else sees
 * them. App ids and the storefront are the only user values that reach a URL, and
 * only ever as validated path segments on a fixed host.
 */

export const AppId = Schema.String.pipe(
  Schema.pattern(/^\d{5,12}$/, { message: () => "App ids are 5–12 digits (from the App Store URL)" }),
);

export const Storefront = Schema.String.pipe(
  Schema.pattern(/^[a-z]{2}$/, { message: () => "Storefront is a two-letter country code" }),
);

const BoundedText = (max: number) =>
  Schema.Trim.pipe(
    Schema.maxLength(max, { message: () => `Keep this under ${max} characters` }),
  );

export const NewSessionInput = Schema.Struct({
  topic: Schema.Trim.pipe(
    Schema.minLength(2, { message: () => "Give the session a topic" }),
    Schema.maxLength(120),
  ),
  icp: Schema.optional(BoundedText(200)),
  keywords: Schema.Array(Schema.Trim.pipe(Schema.minLength(2), Schema.maxLength(40))).pipe(
    Schema.maxItems(8),
  ),
  appIds: Schema.Array(AppId).pipe(Schema.maxItems(5)),
  country: Storefront,
  includeHn: Schema.Boolean,
  pasteText: Schema.optional(BoundedText(20_000)),
  pasteLabel: Schema.optional(BoundedText(60)),
  useAi: Schema.Boolean,
});
export type NewSessionInput = typeof NewSessionInput.Type;

export const TriageEventInput = Schema.Union(
  Schema.Struct({ type: Schema.Literal("REVIEW") }),
  Schema.Struct({ type: Schema.Literal("SAVE") }),
  Schema.Struct({ type: Schema.Literal("UNDO") }),
  Schema.Struct({
    type: Schema.Literal("DISMISS"),
    reason: Schema.Literal(...DismissReasons),
    note: Schema.optional(BoundedText(500)),
  }),
);
export type TriageEventInput = typeof TriageEventInput.Type;
