import { company, Locales } from "@mso-site/core/content";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Shell } from "~/components/shell/shell";
import { localeHtmlLang, requireLocale } from "~/lib/i18n";
import { indexable, siteUrl } from "~/lib/site";
import "../globals.css";

/** Gabarito, SIL Open Font License. The licence sits beside the file. */
const gabarito = localFont({
  src: "../../fonts/gabarito-latin.woff2",
  weight: "400 900",
  display: "swap",
  variable: "--font-gabarito",
});

/**
 * Noto Sans SC subset, SIL Open Font License. Loaded only when the locale is
 * Chinese so other languages never download it.
 */
const notoSansSc = localFont({
  src: "../../fonts/noto-sans-sc.woff2",
  weight: "400",
  display: "swap",
  variable: "--font-noto-sans-sc",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { template: `%s | ${company.name}`, default: company.name },
  robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#d9c8ff" };

export const generateStaticParams = () => Locales.map((lang) => ({ lang }));

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const locale = requireLocale((await params).lang);
  const fonts =
    locale === "zh" ? `${gabarito.variable} ${notoSansSc.variable}` : gabarito.variable;
  return (
    // Next needs the attribute to jump, not scroll smoothly, between routes.
    <html
      lang={localeHtmlLang[locale]}
      data-scroll-behavior="smooth"
      data-locale={locale}
      className={fonts}
    >
      <body>
        <Shell locale={locale}>{children}</Shell>
      </body>
    </html>
  );
}
