/** Client-safe half of the contact form: what the browser and the server agree on. */
export { type ContactDetails, type ContactField, type FieldErrors, isContactField } from "./fields";
export { MESSAGE_MAX_LENGTH, MIN_FILL_MS } from "./limits";
export { type ContactReply, decodeReply } from "./reply";
export { type ContactRequest, decodeFields, decodeSubmission } from "./submission";
