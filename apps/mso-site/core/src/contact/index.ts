/** Client-safe half of the contact form: what the browser and the server agree on. */
export {
  type BudgetOption,
  BudgetOptions,
  type ContactDetails,
  type ContactField,
  ContactFields,
  type FieldErrors,
  isContactField,
  MESSAGE_MAX_LENGTH,
} from "./fields";
export { ContactReply, decodeReply } from "./reply";
export {
  type ContactRequest,
  ContactSubmission,
  decodeFields,
  decodeSubmission,
  MIN_FILL_MS,
} from "./submission";
