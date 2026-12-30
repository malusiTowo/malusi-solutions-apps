import { Either, ParseResult, Schema } from "effect";
import { Locales } from "../content/locales";
import { ContactFields, type FieldErrors, isContactField } from "./fields";

export const ContactSubmission = Schema.Struct({
  ...ContactFields.fields,
  /** Honeypot: hidden from people, so only a script fills it in. */
  website: Schema.String,
  /** How long the form was open. */
  elapsedMs: Schema.Int.pipe(Schema.nonNegative()),
  /** One per set of answers. Repeats of it are the same enquiry. */
  submissionId: Schema.UUID,
  /** Turnstile's token, when the check is switched on. */
  challenge: Schema.optional(Schema.String.pipe(Schema.maxLength(2048))),
  /**
   * Page language the visitor was reading. Optional on the wire: missing or unknown
   * values are stored as English after `normalizeSubmittedLocale`.
   */
  locale: Schema.optional(Schema.Literal(...Locales)),
});

export type ContactSubmission = typeof ContactSubmission.Type;
export type ContactRequest = typeof ContactSubmission.Encoded;

/** One message per field. Problems outside the visible fields leave it empty. */
const toFieldErrors = (error: ParseResult.ParseError): FieldErrors => {
  const errors: Partial<Record<string, string>> = {};
  for (const issue of ParseResult.ArrayFormatter.formatErrorSync(error)) {
    const field = issue.path[0];
    if (isContactField(field)) errors[field] ??= issue.message;
  }
  return errors;
};

const options = { errors: "all", onExcessProperty: "error" } as const;

const decodeWith =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (input: unknown): Either.Either<A, FieldErrors> =>
    Schema.decodeUnknownEither(schema)(input, options).pipe(Either.mapLeft(toFieldErrors));

export const decodeFields = decodeWith(ContactFields);
export const decodeSubmission = decodeWith(ContactSubmission);
