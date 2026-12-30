import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { AnalyticsConsent } from "~/components/analytics-consent";
import { indexable, site, siteUrl } from "~/lib/site";
import { palette, paletteStyle } from "~/theme/crate";
import "./globals.css";

/** Both are SIL Open Font License. The licences sit beside the files. */
const caprasimo = localFont({
  src: "../fonts/caprasimo-latin.woff2",
  weight: "400",
  variable: "--font-display",
});
const familjenGrotesk = localFont({
  src: "../fonts/familjen-grotesk-latin.woff2",
  weight: "400 700",
  variable: "--font-text",
});

const { defaultSeo, theme } = site.settings;

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: defaultSeo.title, template: `%s | ${site.profile.name}` },
  description: defaultSeo.description,
  robots: { index: indexable, follow: indexable },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: palette.ground };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme={theme}
      className={`${caprasimo.variable} ${familjenGrotesk.variable}`}
      style={paletteStyle}
    >
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
        <AnalyticsConsent />
      </body>
    </html>
  );
}
