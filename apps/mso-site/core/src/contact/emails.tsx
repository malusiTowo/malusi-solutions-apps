import { Body, Container, Head, Heading, Hr, Html, Preview, Text } from "@react-email/components";
import {
  budgetLabels,
  confirmationEmailCopy,
  confirmationEmailText,
  copyText,
  findService,
} from "../content";
import type { Locale } from "../content/locales";
import { DEFAULT_LOCALE } from "../content/locales";
import type { Lead } from "./leads";

const colours = {
  lilac: "#d9c8ff",
  ink: "#28104f",
  plum: "#47298a",
  green: "#0a7f42",
  yellow: "#ffd84a",
  white: "#ffffff",
  mist: "#ece3ff",
} as const;

const localeLabel: Readonly<Record<Locale, string>> = {
  en: "English",
  fr: "French",
  es: "Spanish",
  zh: "Simplified Chinese",
};

/** React escapes every value, so markup in a message arrives as text. */
export function LeadNotification({ lead }: { lead: Lead }) {
  const rows = [
    ["Name", lead.name],
    ["Email", lead.email],
    ["Company", lead.company],
    ["Service", findService(lead.service)?.name ?? ""],
    ["Budget", lead.budget === "" ? "" : copyText(budgetLabels[lead.budget])],
    ["Language", localeLabel[lead.locale] ?? lead.locale],
    ["Message", lead.message],
  ].filter(([, text]) => text !== "");
  return (
    <Html>
      <Head />
      <Preview>{`New enquiry from ${lead.name}`}</Preview>
      <Body style={{ backgroundColor: colours.lilac, margin: 0, padding: "32px 16px" }}>
        <Container
          style={{
            maxWidth: "520px",
            margin: "0 auto",
            padding: "32px",
            borderRadius: "28px",
            backgroundColor: colours.white,
            color: colours.ink,
            fontFamily: "Gabarito, Helvetica, Arial, sans-serif",
          }}
        >
          <Heading
            style={{
              margin: "0 0 24px",
              fontSize: "28px",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: "1.05",
              color: colours.ink,
            }}
          >
            New enquiry
          </Heading>
          {rows.map(([name, text]) => (
            <div key={name} style={{ marginBottom: "16px" }}>
              <Text style={{ margin: 0, fontSize: "13px", color: colours.plum }}>{name}</Text>
              <Text
                style={{
                  margin: "4px 0 0",
                  fontSize: "16px",
                  lineHeight: "1.45",
                  whiteSpace: "pre-wrap",
                  color: colours.ink,
                }}
              >
                {text}
              </Text>
            </div>
          ))}
          <Hr style={{ borderColor: colours.mist, margin: "24px 0" }} />
          <Text style={{ margin: 0, fontSize: "14px", color: colours.plum }}>
            Reply to this email to answer them. Reference {lead.submissionId}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Repeats nothing the visitor typed. The address is unverified, so anything echoed
 * here could be used to send a stranger someone else's words.
 */
export function LeadConfirmation({ locale = DEFAULT_LOCALE }: { locale?: Locale }) {
  const copy = confirmationEmailCopy(locale);
  return (
    <Html lang={locale === "zh" ? "zh-Hans" : locale}>
      <Head />
      <Preview>{copy.preview}</Preview>
      <Body style={{ backgroundColor: colours.lilac, margin: 0, padding: "32px 12px" }}>
        <Container
          style={{
            maxWidth: "520px",
            margin: "0 auto",
            overflow: "hidden",
            borderRadius: "32px",
            backgroundColor: colours.white,
            color: colours.ink,
            fontFamily: "Gabarito, Helvetica, Arial, sans-serif",
          }}
        >
          <div style={{ padding: "18px 28px", backgroundColor: colours.ink, color: colours.white }}>
            <Text
              style={{
                margin: 0,
                fontSize: "18px",
                fontWeight: 800,
                letterSpacing: "-0.02em",
              }}
            >
              Malusi Solutions
            </Text>
          </div>
          <div style={{ padding: "36px 28px 40px" }}>
            <div
              style={{
                display: "inline-block",
                marginBottom: "20px",
                padding: "8px 16px",
                borderRadius: "999px",
                backgroundColor: colours.yellow,
                fontSize: "13px",
                fontWeight: 700,
                color: colours.ink,
              }}
            >
              {copy.preview}
            </div>
            <Heading
              style={{
                margin: "0 0 16px",
                fontSize: "40px",
                fontWeight: 800,
                letterSpacing: "-0.035em",
                lineHeight: "0.95",
                color: colours.ink,
              }}
            >
              {copy.heading}
            </Heading>
            <Text style={{ margin: "0 0 14px", fontSize: "17px", lineHeight: "1.45" }}>
              {copy.thanks}
            </Text>
            <Text style={{ margin: "0 0 14px", fontSize: "17px", lineHeight: "1.45" }}>
              {copy.next}
            </Text>
            <div
              style={{
                marginTop: "28px",
                padding: "18px 20px",
                borderRadius: "22px",
                backgroundColor: colours.green,
                color: colours.white,
              }}
            >
              <Text style={{ margin: 0, fontSize: "15px", lineHeight: "1.4" }}>{copy.ignore}</Text>
            </div>
            <Text
              style={{
                margin: "28px 0 0",
                fontSize: "15px",
                fontWeight: 700,
                color: colours.plum,
              }}
            >
              {copy.signOff}
            </Text>
          </div>
        </Container>
      </Body>
    </Html>
  );
}

export const leadConfirmationPlainText = (locale: Locale = DEFAULT_LOCALE): string =>
  confirmationEmailText(confirmationEmailCopy(locale));
