import { makeContactRuntime } from "@mso-site/core/contact/server";
import { resolveContactMode } from "@mso-site/core/deployment";
import { env } from "~/env";
import { reportAlert } from "./report";

export const contactMode = resolveContactMode(env);

let runtime: ReturnType<typeof makeContactRuntime> | undefined;

/** Built on the first live submission and kept for the life of the instance. */
export const contactRuntime = () => {
  if (contactMode.kind !== "live") throw new Error("The contact form is not live");
  runtime ??= makeContactRuntime(contactMode.config, reportAlert);
  return runtime;
};
