import "@fontsource-variable/geist";
import "@fontsource-variable/ibm-plex-sans";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/source-serif-4";
import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { directionBootScript, directionStylesheet } from "~/design/directions";
import { env } from "~/env";
import "./globals.css";

export const metadata: Metadata = {
  title: "Idea Discovery — opportunity finder (prototype)",
  description:
    "Collect user pain from permitted sources, cluster it, and rank opportunities with explainable scores.",
};

const hasClerk = !!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export default function RootLayout({ children }: { children: ReactNode }) {
  const content = (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Static strings built from our own token map — no user input reaches them. */}
        <style dangerouslySetInnerHTML={{ __html: directionStylesheet() }} />
        <script dangerouslySetInnerHTML={{ __html: directionBootScript }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">{children}</body>
    </html>
  );
  return hasClerk ? <ClerkProvider>{content}</ClerkProvider> : content;
}
