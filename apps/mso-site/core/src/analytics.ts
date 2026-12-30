import type { ContactReply } from "./contact";

/**
 * The site's analytics events. None may carry anything a visitor typed. A type alias,
 * so that an event missing from this list is a type error rather than an extra key.
 */
export type MsoSiteEvents = {
  cta_clicked: { placement: string; locale: string };
  contact_form_started: { locale: string };
  contact_form_submitted: { service: string; locale: string };
  contact_form_failed: {
    outcome: Exclude<ContactReply["status"], "accepted" | "demo"> | "network";
    locale: string;
  };
};
