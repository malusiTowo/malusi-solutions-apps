import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { AllWork } from "~/components/sections/work";
import { pageMetadata } from "~/lib/site";

export const metadata = pageMetadata({
  path: "/work",
  title: "Work",
  description: "Projects, who they were for, and what changed.",
});

export default function WorkPage() {
  return (
    <>
      <PageHead title="Selected work." lead="Who it was for, what was built, and what changed.">
        <StartProject placement="work-head" />
      </PageHead>
      <AllWork />
      <Closing />
    </>
  );
}
