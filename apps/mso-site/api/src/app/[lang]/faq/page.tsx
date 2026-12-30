import { uiFor } from "@mso-site/core/content";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { FaqAll } from "~/components/sections/faq-list";
import { PageHead } from "~/components/sections/page-head";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata } from "~/lib/site";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return pageMetadata({
    locale,
    path: "/faq",
    title: ui.metadata.faqTitle,
    description: ui.metadata.faqDescription,
  });
}

export default async function FaqPage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return (
    <>
      <PageHead tone="yellow" title={ui.faq.pageTitle} lead={ui.faq.pageLead}>
        <StartProject locale={locale} placement="faq-head" />
      </PageHead>
      <FaqAll locale={locale} />
      <Closing locale={locale} />
    </>
  );
}
