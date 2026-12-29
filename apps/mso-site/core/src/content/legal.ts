import { company } from "./company";
import { type Copy, placeholder } from "./placeholder";

/** Leads older than this are deleted by the daily job, and the policy says so. */
export const LEAD_RETENTION_MONTHS = 12;

/**
 * Stored with every lead beside the time consent was given. Change it whenever the
 * privacy policy or the consent wording changes.
 */
export const PRIVACY_POLICY_VERSION = "draft-2026-12-29";

export interface LegalSection {
  readonly heading: string;
  readonly body: readonly Copy[];
}

export interface LegalDocument {
  readonly title: string;
  readonly sections: readonly LegalSection[];
}

/**
 * Draft. The statements describe what this website does with data; everything that
 * is a legal position is left for Malusi to supply or approve.
 */
export const privacyPolicy: LegalDocument = {
  title: "Privacy policy",
  sections: [
    {
      heading: "Who is responsible",
      body: [
        placeholder("Responsible party", "Registered name, address and a contact for privacy."),
      ],
    },
    {
      heading: "What the contact form collects",
      body: [
        "Your name, email address and message, and your company, the service you're interested in and your budget if you choose to give them.",
        "The form also records when you gave consent and which version of this policy applied.",
      ],
    },
    {
      heading: "What it is used for",
      body: [
        `${company.name} uses these details to reply to your enquiry. They are not used for marketing unless you agree to that separately.`,
        placeholder("Legal basis", "The basis for processing under the laws that apply."),
      ],
    },
    {
      heading: "How long it is kept",
      body: [
        `Enquiries are deleted from the website's database after ${LEAD_RETENTION_MONTHS} months.`,
      ],
    },
    {
      heading: "Who else handles it",
      body: [
        "The website is hosted by Vercel, enquiries are stored in a Neon database, and email is delivered by Resend.",
        placeholder("Transfers", "Where these providers process data and the safeguards in place."),
      ],
    },
    {
      heading: "Spam protection",
      body: [
        "To limit repeated submissions, the site keeps one-way codes made from your network address and email address for up to two days. Your network address is not stored with your enquiry.",
      ],
    },
    {
      heading: "Analytics",
      body: [
        "If analytics is switched on, the site asks first and loads it only when you agree. You can change your choice at any time from the link at the bottom of each page.",
      ],
    },
    {
      heading: "Your rights",
      body: [
        placeholder(
          "Your rights",
          "How to ask for access, correction or deletion, and how to complain.",
        ),
      ],
    },
  ],
};

export const legalNotice: LegalDocument = {
  title: "Legal notice",
  sections: [
    {
      heading: "Company details",
      body: [
        placeholder(
          "Company details",
          "Registered name, registration number, address and tax number.",
        ),
      ],
    },
    { heading: "Contact", body: [company.email, company.phone] },
    {
      heading: "Responsible for content",
      body: [placeholder("Responsible person")],
    },
    {
      heading: "Terms of use",
      body: [
        placeholder("Terms of use", "Liability, links to other sites, and rights in the content."),
      ],
    },
  ],
};
