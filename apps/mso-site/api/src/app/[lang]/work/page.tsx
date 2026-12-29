import { uiFor } from "@mso-site/core/content";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { AllWork } from "~/components/sections/work";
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
    path: "/work",
    title: ui.metadata.workTitle,
    description: ui.metadata.workDescription,
  });
}

export default async function WorkPage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const ui = uiFor(locale);
  return (
    <>
      <PageHead title={ui.work.pageTitle} lead={ui.work.pageLead}>
        <StartProject locale={locale} placement="work-head" />
      </PageHead>
      <AllWork locale={locale} />
      <Closing locale={locale} />
    </>
  );
}
