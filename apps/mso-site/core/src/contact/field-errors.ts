/**
 * Stable codes for contact-field validation. The server returns these in `invalid`
 * replies; the client maps them to the page's locale. English wording stays the
 * source of truth for meaning, but never travels as the wire value.
 */
export const FieldErrorCodes = [
  "name_required",
  "name_too_long",
  "name_plain",
  "email_required",
  "email_invalid",
  "email_too_long",
  "company_too_long",
  "company_plain",
  "service_invalid",
  "budget_invalid",
  "message_required",
  "message_too_long",
  "message_plain",
  "consent_required",
] as const;

export type FieldErrorCode = (typeof FieldErrorCodes)[number];

/** English messages still used by Effect Schema annotations and as the fallback dictionary. */
export const fieldErrorMessageEn: Readonly<Record<FieldErrorCode, string>> = {
  name_required: "Enter your name.",
  name_too_long: "Use 120 characters or fewer.",
  name_plain: "Keep this to one line of plain text.",
  email_required: "Enter your email address.",
  email_invalid: "Enter an email address in the format name@example.com.",
  email_too_long: "Use 254 characters or fewer.",
  company_too_long: "Use 160 characters or fewer.",
  company_plain: "Keep this to one line of plain text.",
  service_invalid: "Choose one of the listed services.",
  budget_invalid: "Choose one of the listed ranges.",
  message_required: "Tell us what you need, even in one sentence.",
  message_too_long: "Use 5,000 characters or fewer.",
  message_plain: "Remove the hidden characters from this text.",
  consent_required: "Tick the box so we can use these details to reply.",
};

const byEnglish = new Map(
  Object.entries(fieldErrorMessageEn).map(([code, message]) => [message, code as FieldErrorCode]),
);

/** Map a known English schema message to its code; unknown text is left alone. */
export const codeForEnglishMessage = (message: string): string => byEnglish.get(message) ?? message;

const isFieldErrorCode = (value: string): value is FieldErrorCode =>
  Object.hasOwn(fieldErrorMessageEn, value);

/**
 * Translate a code (or a legacy English message) with a locale dictionary.
 * Missing dictionary entries fall back to English and may report via `onFallback`.
 * Unknown codes pass through unchanged so rendering never crashes.
 */
export const localizeFieldError = (
  codeOrMessage: string,
  dictionary: Readonly<Partial<Record<FieldErrorCode, string>>>,
  onFallback?: (key: string) => void,
): string => {
  const code = isFieldErrorCode(codeOrMessage)
    ? codeOrMessage
    : byEnglish.get(codeOrMessage);
  if (code !== undefined) {
    const local = dictionary[code];
    if (local !== undefined) return local;
    onFallback?.(code);
    return fieldErrorMessageEn[code];
  }
  onFallback?.(codeOrMessage);
  return codeOrMessage;
};
