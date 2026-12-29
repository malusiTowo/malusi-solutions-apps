import { makeWidgetFailureHandler } from "@mso-site/core/contact/server";
import { after } from "next/server";
import { contactMode, contactRuntime } from "~/lib/contact";
import { flushReports, reportAlert } from "~/lib/report";

const handle = makeWidgetFailureHandler({
  mode: contactMode,
  report: reportAlert,
  runtime: contactRuntime,
});

export const POST = async (request: Request): Promise<Response> => {
  after(flushReports);
  return handle(request);
};
