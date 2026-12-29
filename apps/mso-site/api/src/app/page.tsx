import { company } from "@mso-site/core/content";
import { Closing } from "~/components/sections/closing";
import { FaqPreview } from "~/components/sections/faq-list";
import { Hero } from "~/components/sections/hero";
import { ProcessPath } from "~/components/sections/process-path";
import { ServicesOverview } from "~/components/sections/services-overview";
import { Testimonials } from "~/components/sections/testimonials";
import { SelectedWork } from "~/components/sections/work";
import { pageMetadata, siteUrl } from "~/lib/site";

export const metadata = pageMetadata({ path: "/" });

/** Only what is known. Add an address, logo or profiles here once they are supplied. */
const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: company.name,
  url: siteUrl.href,
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        // Built from constants above, with no visitor input. `<` is escaped regardless.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organization).replaceAll("<", String.raw`\u003c`),
        }}
      />
      <Hero />
      <ServicesOverview />
      <SelectedWork />
      <ProcessPath />
      <Testimonials />
      <FaqPreview />
      <Closing />
    </>
  );
}
