import { company } from "@mso-site/core/content";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Shell } from "~/components/shell/shell";
import { indexable, siteUrl } from "~/lib/site";
import "./globals.css";

/** Gabarito, SIL Open Font License. The licence sits beside the file. */
const gabarito = localFont({
  src: "../fonts/gabarito-latin.woff2",
  weight: "400 900",
  display: "swap",
  variable: "--font-gabarito",
});

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { template: `%s | ${company.name}`, default: company.name },
  robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#d9c8ff" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Next needs the attribute to jump, not scroll smoothly, between routes.
    <html lang="en" data-scroll-behavior="smooth" className={gabarito.variable}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
