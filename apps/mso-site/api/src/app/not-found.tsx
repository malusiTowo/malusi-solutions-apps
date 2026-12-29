import type { Metadata } from "next";
import { Actions } from "~/components/cta-link";
import { PageHead } from "~/components/sections/page-head";
import { ToyPit } from "~/components/toys/toy-pit";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <PageHead
        tone="yellow"
        title="That piece isn’t in the box."
        lead="The page doesn’t exist, or it has moved. Try the menu, or start from the beginning."
      >
        <Actions placement="not-found" secondary={{ href: "/", label: "Back to the home page" }} />
      </PageHead>
      <ToyPit />
    </>
  );
}
