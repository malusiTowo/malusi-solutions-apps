import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getContent } from "~/lib/content";
import "./globals.css";

export function generateMetadata(): Metadata {
  const { defaultSeo } = getContent().settings;
  return {
    title: { default: defaultSeo.title, template: `%s | ${defaultSeo.title}` },
    description: defaultSeo.description,
    // Nothing here is ready to be found yet. Lift this when the real site ships.
    robots: { index: false, follow: false },
  };
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
