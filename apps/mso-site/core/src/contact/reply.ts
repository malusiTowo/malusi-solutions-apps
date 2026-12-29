import { Schema } from "effect";

/** Everything the contact endpoint can answer. The form renders one state per status. */
export const ContactReply = Schema.Union(
  Schema.Struct({ status: Schema.Literal("accepted") }),
  /** Preview only: the answers were checked, and nothing was stored or sent. */
  Schema.Struct({ status: Schema.Literal("demo") }),
  Schema.Struct({
    status: Schema.Literal("invalid"),
    fields: Schema.Record({ key: Schema.String, value: Schema.String }),
  }),
  Schema.Struct({ status: Schema.Literal("rate_limited"), retryAfterSeconds: Schema.Int }),
  Schema.Struct({ status: Schema.Literal("challenge_failed") }),
  /** Not a request the site's own form would make. */
  Schema.Struct({ status: Schema.Literal("rejected") }),
  /** Nothing was stored or sent. */
  Schema.Struct({ status: Schema.Literal("unavailable") }),
);
export type ContactReply = typeof ContactReply.Type;

export const decodeReply = Schema.decodeUnknownEither(ContactReply);
