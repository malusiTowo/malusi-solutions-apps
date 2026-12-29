import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { FaqAll } from "~/components/sections/faq-list";
import { PageHead } from "~/components/sections/page-head";
import { pageMetadata } from "~/lib/site";

export const metadata = pageMetadata({
  path: "/faq",
  title: "Questions",
  description: "Cost, timing, ownership and what happens after launch.",
});

export default function FaqPage() {
  return (
    <>
      <PageHead
        tone="yellow"
        title="Good questions."
        lead="The ones that come up before any project. Yours isn’t here? Ask it when you write."
      >
        <StartProject placement="faq-head" />
      </PageHead>
      <FaqAll />
      <Closing />
    </>
  );
}
