/** Client-safe half of the contact form: what the browser and the server agree on. */
export type { ContactField, FieldErrors } from "./fields";
export {
  codeForEnglishMessage,
  type FieldErrorCode,
  FieldErrorCodes,
  localizeFieldError,
} from "./field-errors";
export { type ContactReply, decodeReply } from "./reply";
export { type ContactRequest, decodeFields } from "./submission";
