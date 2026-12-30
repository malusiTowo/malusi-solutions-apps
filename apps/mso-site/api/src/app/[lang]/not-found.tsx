import type { Metadata } from "next";
import { uiFor } from "@mso-site/core/content";
import { DEFAULT_LOCALE } from "~/lib/i18n";
import { NotFoundView } from "./not-found-view";

const ui = uiFor(DEFAULT_LOCALE);

export const metadata: Metadata = { title: ui.notFound.title };

export default function NotFound() {
  return <NotFoundView />;
}
