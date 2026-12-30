import { contentFor, localeHtmlLang } from "@mso-site/core/content";
import { Closing } from "~/components/sections/closing";
import { FaqPreview } from "~/components/sections/faq-list";
import { Hero } from "~/components/sections/hero";
import { ProcessPath } from "~/components/sections/process-path";
import { ServicesOverview } from "~/components/sections/services-overview";
import { Testimonials } from "~/components/sections/testimonials";
import { SelectedWork } from "~/components/sections/work";
import { requireLocale } from "~/lib/i18n";
import { pageMetadata, siteUrl } from "~/lib/site";

interface Props {
  readonly params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).lang);
  return pageMetadata({ locale, path: "/" });
}

export default async function HomePage({ params }: Props) {
  const locale = requireLocale((await params).lang);
  const { company } = contentFor(locale);
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: company.name,
    url: siteUrl.href,
    inLanguage: localeHtmlLang[locale],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organization).replaceAll("<", String.raw`\u003c`),
        }}
      />
      <Hero locale={locale} />
      <ServicesOverview locale={locale} />
      <SelectedWork locale={locale} />
      <ProcessPath locale={locale} />
      <Testimonials locale={locale} />
      <FaqPreview locale={locale} />
      <Closing locale={locale} />
    </>
  );
}
