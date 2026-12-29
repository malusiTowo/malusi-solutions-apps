import { PRIVACY_POLICY_VERSION, privacyPolicy } from "@mso-site/core/content";
import { LegalPage } from "~/components/sections/legal-document";
import { pageMetadata } from "~/lib/site";

export const metadata = pageMetadata({
  path: "/privacy",
  title: privacyPolicy.title,
  description: "What this website collects, why, and how long it is kept.",
});

export default function PrivacyPage() {
  return <LegalPage document={privacyPolicy} lead={`Version ${PRIVACY_POLICY_VERSION}`} />;
}
