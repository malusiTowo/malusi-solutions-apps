import type { Metadata } from "next";
import { uiFor } from "@mso-site/core/content";
import { Actions } from "~/components/cta-link";
import { PageHead } from "~/components/sections/page-head";
import { ToyPit } from "~/components/toys/toy-pit";
import { DEFAULT_LOCALE, localizedPath } from "~/lib/i18n";

export const metadata: Metadata = { title: "Page not found" };

/** Locale-segment 404. Uses English copy; unknown locales never reach a valid layout locale. */
export default function NotFound() {
  const locale = DEFAULT_LOCALE;
  const ui = uiFor(locale);
  return (
    <>
      <PageHead tone="yellow" title={ui.notFound.heading} lead={ui.notFound.lead}>
        <Actions
          locale={locale}
          placement="not-found"
          secondary={{ href: localizedPath(locale, "/"), label: ui.notFound.backHome }}
        />
      </PageHead>
      <ToyPit />
    </>
  );
}
