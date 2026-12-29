import type { ContactReply, ContactRequest } from "@mso-site/core/contact";

/** `network`: no usable answer came back, so whether it arrived is unknown. */
export type SendResult = ContactReply | { readonly status: "network" };

/** Longer than the server's own limit, so a slow answer is still heard. */
const TIMEOUT_MS = 65_000;

/** The form's rules, fetched when someone starts typing so the page loads without them. */
export const loadRules = () => import("@mso-site/core/contact");

export const sendEnquiry = async (request: ContactRequest): Promise<SendResult> => {
  try {
    const { decodeReply } = await loadRules();
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const reply = decodeReply(await response.json());
    return reply._tag === "Right" ? reply.right : { status: "network" };
  } catch {
    return { status: "network" };
  }
};

let widgetFailureReported = false;

/** Tell the server the spam check is broken, once per page load. Nothing about the visitor is sent. */
export const reportWidgetFailure = (): void => {
  if (widgetFailureReported) return;
  widgetFailureReported = true;
  fetch("/api/contact/widget-failure", { method: "POST", keepalive: true }).catch(() => {});
};
