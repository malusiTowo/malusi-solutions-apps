import { EmailLayout } from "@repo/email/components";
import { budgetLabels, company, copyText, findService } from "../content";
import type { Lead } from "./leads";

const value = { color: "#FFFFFF", margin: "0 0 16px", whiteSpace: "pre-wrap" } as const;
const label = { margin: 0, fontSize: "14px" } as const;

/** React escapes every value, so markup in a message arrives as text. */
export function LeadNotification({ lead }: { lead: Lead }) {
  const rows = [
    ["Name", lead.name],
    ["Email", lead.email],
    ["Company", lead.company],
    ["Service", findService(lead.service)?.name ?? ""],
    ["Budget", lead.budget === "" ? "" : copyText(budgetLabels[lead.budget])],
    ["Message", lead.message],
  ].filter(([, text]) => text !== "");
  return (
    <EmailLayout preview={`New enquiry from ${lead.name}`}>
      {rows.map(([name, text]) => (
        <div key={name}>
          <p style={label}>{name}</p>
          <p style={value}>{text}</p>
        </div>
      ))}
      <p style={label}>Reply to this email to answer them. Reference {lead.submissionId}</p>
    </EmailLayout>
  );
}

/**
 * Repeats nothing the visitor typed. The address is unverified, so anything echoed
 * here could be used to send a stranger someone else's words.
 */
export function LeadConfirmation() {
  return (
    <EmailLayout preview="We have your enquiry">
      <p style={value}>Thanks for getting in touch. {company.name} has your enquiry.</p>
      <p style={value}>A person will read it and reply to this address.</p>
      <p style={label}>If you didn’t send an enquiry, you can ignore this email.</p>
    </EmailLayout>
  );
}
