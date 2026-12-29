import type { EventMap } from "@repo/analytics";
import type { ContactReply } from "./contact";

/** The site's analytics events. None may carry anything a visitor typed. */
export interface MsoSiteEvents extends EventMap {
  cta_clicked: { placement: string };
  contact_form_started: undefined;
  contact_form_submitted: { service: string };
  contact_form_failed: {
    outcome: Exclude<ContactReply["status"], "accepted" | "demo"> | "network";
  };
}
