import { legalNotice } from "@mso-site/core/content";
import { LegalPage } from "~/components/sections/legal-document";
import { pageMetadata } from "~/lib/site";

export const metadata = pageMetadata({
  path: "/legal",
  title: legalNotice.title,
  description: "Who publishes this website, and on what terms.",
});

export default function LegalNoticePage() {
  return <LegalPage document={legalNotice} lead="Who publishes this website, and on what terms." />;
}
