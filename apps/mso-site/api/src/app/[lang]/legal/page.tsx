import { contentFor, uiFor } from "@mso-site/core/content";
import { LegalPage } from "~/components/sections/legal-document";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { legalNotice } = contentFor(locale);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/legal",
    title: legalNotice.title,
    description: ui.metadata.legalDescription,
  });
}

export default async function LegalNoticePage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { legalNotice } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <LegalPage locale={locale} document={legalNotice} lead={ui.metadata.legalDescription} />
  );
}
