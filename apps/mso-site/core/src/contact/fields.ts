import { Schema } from "effect";
import { ServiceSlugs } from "../content/services";

export const MESSAGE_MAX_LENGTH = 5000;

/** No price ranges have been supplied, so all but the first are labelled slots. */
export const BudgetOptions = ["unsure", "range-1", "range-2", "range-3"] as const;
export type BudgetOption = (typeof BudgetOptions)[number];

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

export const EmailAddress = Schema.Trim.pipe(
  Schema.maxLength(254, { message: () => "Use 254 characters or fewer." }),
  Schema.pattern(EMAIL, {
    message: () => "Enter an email address in the format name@example.com.",
  }),
);

const line = (max: number) =>
  Schema.Trim.pipe(
    Schema.maxLength(max, { message: () => `Use ${max} characters or fewer.` }),
    Schema.pattern(PLAIN_LINE, { message: () => "Keep this to one line of plain text." }),
  );

const optionalChoice = <A extends string>(allowed: readonly A[], message: string) =>
  Schema.optionalWith(
    Schema.Literal("", ...allowed).annotations({ message: () => ({ message, override: true }) }),
    { default: () => "" as const },
  );

/** What a person fills in. Shared by the form and the server, so both give the same answers. */
export const ContactFields = Schema.Struct({
  name: line(120).pipe(Schema.minLength(1, { message: () => "Enter your name." })),
  email: Schema.Trim.pipe(
    Schema.minLength(1, { message: () => "Enter your email address." }),
    Schema.compose(EmailAddress),
  ),
  company: Schema.optionalWith(line(160), { default: () => "" }),
  service: optionalChoice(ServiceSlugs, "Choose one of the listed services."),
  budget: optionalChoice(BudgetOptions, "Choose one of the listed ranges."),
  message: Schema.Trim.pipe(
    Schema.minLength(1, { message: () => "Tell us what you need, even in one sentence." }),
    Schema.maxLength(MESSAGE_MAX_LENGTH, {
      message: () => `Use ${MESSAGE_MAX_LENGTH.toLocaleString("en")} characters or fewer.`,
    }),
    Schema.pattern(PLAIN_TEXT, { message: () => "Remove the hidden characters from this text." }),
  ),
  consent: Schema.Literal(true).annotations({
    message: () => ({
      message: "Tick the box so we can use these details to reply.",
      override: true,
    }),
  }),
});

export type ContactDetails = typeof ContactFields.Type;
export type ContactField = keyof ContactDetails;
export type FieldErrors = Readonly<Partial<Record<ContactField, string>>>;

export const isContactField = (key: unknown): key is ContactField =>
  typeof key === "string" && Object.hasOwn(ContactFields.fields, key);
