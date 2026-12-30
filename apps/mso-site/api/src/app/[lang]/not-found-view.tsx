"use client";

import { parseLocale, uiFor } from "@mso-site/core/content";
import { useParams } from "next/navigation";
import { Actions } from "~/components/cta-link";
import { PageHead } from "~/components/sections/page-head";
import { ToyPit } from "~/components/toys/toy-pit";
import { readBrowserLocale } from "~/lib/browser-locale";
import { localizedPath } from "~/lib/i18n";

export function NotFoundView() {
  const params = useParams();
  const locale = parseLocale(params?.lang) ?? readBrowserLocale();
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
