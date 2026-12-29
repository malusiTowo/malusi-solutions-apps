import { Schema } from "effect";
import { BudgetOptions } from "../content/budgets";
import { ServiceSlugs } from "../content/services";
import { fieldErrorMessageEn } from "./field-errors";
import { MESSAGE_MAX_LENGTH } from "./limits";

/**
 * Name, email and company reach email headers and an inbox list. Line breaks and
 * other control characters could forge a header, and bidirectional overrides could
 * make a name read as something else.
 */
const PLAIN_LINE = /^[^\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]*$/u;

/** Tabs and line breaks are fine in a message. Postgres refuses NUL, and nobody types the rest. */
const PLAIN_TEXT = /^(?:[^\p{Cc}]|[\t\n\r])*$/u;

/**
 * The address format browsers use for `type="email"`, plus at least one dot in the
 * domain. It has no room for commas, brackets or quotes, so a value can only ever
 * be one address when it becomes a `Reply-To`.
 */
const EMAIL =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

/**
 * Schema annotations carry stable error codes. The client turns them into the page's
 * language; English wording lives in `field-errors.ts` as the fallback dictionary.
 */
export const EmailAddress = Schema.Trim.pipe(
  Schema.maxLength(254, { message: () => "email_too_long" }),
  Schema.pattern(EMAIL, { message: () => "email_invalid" }),
);

const line = (max: number, tooLong: "name_too_long" | "company_too_long", plain: "name_plain" | "company_plain") =>
  Schema.Trim.pipe(
    Schema.maxLength(max, { message: () => tooLong }),
    Schema.pattern(PLAIN_LINE, { message: () => plain }),
  );

const optionalChoice = <A extends string>(allowed: readonly A[], code: "service_invalid" | "budget_invalid") =>
  Schema.optionalWith(
    Schema.Literal("", ...allowed).annotations({
      message: () => ({ message: code, override: true }),
    }),
    { default: () => "" as const },
  );

/** What a person fills in. Shared by the form and the server, so both give the same answers. */
export const ContactFields = Schema.Struct({
  name: line(120, "name_too_long", "name_plain").pipe(
    Schema.minLength(1, { message: () => "name_required" }),
  ),
  email: Schema.Trim.pipe(
    Schema.minLength(1, { message: () => "email_required" }),
    Schema.compose(EmailAddress),
  ),
  company: Schema.optionalWith(line(160, "company_too_long", "company_plain"), { default: () => "" }),
  service: optionalChoice(ServiceSlugs, "service_invalid"),
  budget: optionalChoice(BudgetOptions, "budget_invalid"),
  message: Schema.Trim.pipe(
    Schema.minLength(1, { message: () => "message_required" }),
    Schema.maxLength(MESSAGE_MAX_LENGTH, { message: () => "message_too_long" }),
    Schema.pattern(PLAIN_TEXT, { message: () => "message_plain" }),
  ),
  consent: Schema.Literal(true).annotations({
    message: () => ({ message: "consent_required", override: true }),
  }),
});

/** @deprecated Prefer codes + `localizeFieldError`. Kept so older tests can name English text. */
export const englishFieldErrors = fieldErrorMessageEn;

export type ContactDetails = typeof ContactFields.Type;
export type ContactField = keyof ContactDetails;
export type FieldErrors = Readonly<Partial<Record<ContactField, string>>>;

export const isContactField = (key: unknown): key is ContactField =>
  typeof key === "string" && Object.hasOwn(ContactFields.fields, key);
