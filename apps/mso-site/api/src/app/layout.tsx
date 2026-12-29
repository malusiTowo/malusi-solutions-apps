import "@fontsource-variable/albert-sans/wght.css";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/besley/wght.css";
import "@fontsource-variable/besley/wght-italic.css";
import "@fontsource-variable/figtree/wght.css";
import "@fontsource-variable/gabarito/wght.css";
import "@fontsource-variable/mona-sans/wdth.css";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/overpass/wght.css";
import "@fontsource-variable/schibsted-grotesk/wght.css";
import "@fontsource-variable/ysabeau/wght.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Malusi Solutions — prototype",
  description: "Visual directions for the Malusi Solutions website.",
  // No brand mark has been supplied, so stop browsers asking for a default one.
  icons: { icon: "data:," },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Next needs this to jump, not scroll smoothly, between routes.
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
