import { handleContactRequest } from "@mso-site/core/contact/server";
import { after } from "next/server";
import { contactMode, contactRuntime } from "~/lib/contact";
import { flushReports, reportAlert } from "~/lib/report";

/** Covers three email attempts and every database call at their longest. */
export const maxDuration = 60;

export const POST = async (request: Request): Promise<Response> => {
  after(flushReports);
  return handleContactRequest(request, {
    mode: contactMode,
    report: reportAlert,
    runtime: contactRuntime,
  });
};
