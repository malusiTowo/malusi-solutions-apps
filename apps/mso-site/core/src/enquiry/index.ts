import { Data, Effect, ParseResult, Schema } from "effect";
import { ServiceSlugs } from "../content/services";

/** No price ranges have been supplied, so the options are labelled slots. */
export const BudgetOptions = ["unsure", "range-1", "range-2", "range-3"] as const;
export type BudgetOption = (typeof BudgetOptions)[number];

export const MESSAGE_MAX_LENGTH = 5000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Name, email and company end up in email headers in the full build. */
const SINGLE_LINE = /^[^\r\n]*$/;

const requiredLine = (missing: string, max: number, tooLong: string) =>
  Schema.Trim.pipe(
    Schema.minLength(1, { message: () => missing }),
    Schema.maxLength(max, { message: () => tooLong }),
    Schema.pattern(SINGLE_LINE, { message: () => "Keep this on one line." }),
  );

const blankAsUndefined = <A extends string>(allowed: readonly A[], message: string) =>
  Schema.Literal("", ...allowed).annotations({ message: () => ({ message, override: true }) });

export const EnquirySchema = Schema.Struct({
  name: requiredLine("Enter your name.", 120, "Use 120 characters or fewer."),
  email: requiredLine("Enter your email address.", 254, "Use 254 characters or fewer.").pipe(
    Schema.pattern(EMAIL, {
      message: () => "Enter an email address in the format name@example.com.",
    }),
  ),
  company: Schema.Trim.pipe(
    Schema.maxLength(160, { message: () => "Use 160 characters or fewer." }),
    Schema.pattern(SINGLE_LINE, { message: () => "Keep this on one line." }),
  ),
  service: blankAsUndefined(ServiceSlugs, "Choose one of the listed services."),
  budget: blankAsUndefined(BudgetOptions, "Choose one of the listed ranges."),
  message: Schema.Trim.pipe(
    Schema.minLength(1, { message: () => "Tell us what you need, even in one sentence." }),
    Schema.maxLength(MESSAGE_MAX_LENGTH, {
      message: () => `Use ${MESSAGE_MAX_LENGTH.toLocaleString("en")} characters or fewer.`,
    }),
  ),
  consent: Schema.Literal(true).annotations({
    message: () => ({
      message: "Tick the box so we can use these details to reply.",
      override: true,
    }),
  }),
  /** Honeypot: hidden from people, so only a script fills it in. */
  website: Schema.String,
});

export type Enquiry = typeof EnquirySchema.Type;
export type EnquiryField = keyof Enquiry;
export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

/** What the form holds before it is validated. */
export interface EnquiryDraft {
  readonly name: string;
  readonly email: string;
  readonly company: string;
  readonly service: string;
  readonly budget: string;
  readonly message: string;
  readonly consent: boolean;
  readonly website: string;
}

export const emptyEnquiry: EnquiryDraft = {
  name: "",
  email: "",
  company: "",
  service: "",
  budget: "",
  message: "",
  consent: false,
  website: "",
};

export class EnquiryInvalid extends Data.TaggedError("EnquiryInvalid")<{
  readonly errors: EnquiryErrors;
}> {}

const isField = (key: PropertyKey | undefined): key is EnquiryField =>
  typeof key === "string" && Object.hasOwn(EnquirySchema.fields, key);

const toFieldErrors = (error: ParseResult.ParseError): EnquiryErrors => {
  const errors: EnquiryErrors = {};
  for (const issue of ParseResult.ArrayFormatter.formatErrorSync(error)) {
    const field = issue.path[0];
    if (isField(field)) errors[field] ??= issue.message;
  }
  return errors;
};

/** Decode a draft, reporting one message per field. */
export const validateEnquiry = (draft: unknown): Effect.Effect<Enquiry, EnquiryInvalid> =>
  Schema.decodeUnknown(EnquirySchema)(draft, {
    errors: "all",
    onExcessProperty: "error",
  }).pipe(Effect.mapError((error) => new EnquiryInvalid({ errors: toFieldErrors(error) })));
