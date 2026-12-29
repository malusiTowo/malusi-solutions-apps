import { contentFor, PRIVACY_POLICY_VERSION, uiFor } from "@mso-site/core/content";
import { LegalPage } from "~/components/sections/legal-document";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { privacyPolicy } = contentFor(locale);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/privacy",
    title: privacyPolicy.title,
    description: ui.metadata.privacyDescription,
  });
}

export default async function PrivacyPage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { privacyPolicy } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <LegalPage
      locale={locale}
      document={privacyPolicy}
      lead={ui.metadata.privacyVersion(PRIVACY_POLICY_VERSION)}
    />
  );
}
