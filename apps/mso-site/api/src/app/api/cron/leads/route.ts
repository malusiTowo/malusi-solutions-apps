import { handleMaintenanceRequest } from "@mso-site/core/contact/server";
import { after } from "next/server";
import { env } from "~/env";
import { flushReports, reportAlert } from "~/lib/report";

export const maxDuration = 60;

/** Called once a day by Vercel Cron. See `vercel.json`. */
export const GET = async (request: Request): Promise<Response> => {
  after(flushReports);
  return handleMaintenanceRequest(request, env, reportAlert);
};
