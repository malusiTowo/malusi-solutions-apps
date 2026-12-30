import type { Metadata } from "next";
import Link from "next/link";
import { Gatefold } from "~/components/gatefold";
import { LinerNotes } from "~/components/liner-notes";
import { Spines } from "~/components/spines";
import { site } from "~/lib/site";
import { sleeveStyle } from "~/theme/crate";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <main id="main" tabIndex={-1} style={sleeveStyle("levels")}>
        <Gatefold owner={site.profile.name} title="Not in this crate." icon="levels">
          <p>
            That page doesn’t exist, or it has moved. Go back to the <Link href="/">home page</Link>{" "}
            or pick a sleeve below.
          </p>
        </Gatefold>
      </main>
      <Spines site={site} />
      <LinerNotes profile={site.profile} />
    </>
  );
}
