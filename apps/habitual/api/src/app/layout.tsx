import { ClerkProvider } from "@clerk/nextjs";
import { AnnotateMount } from "@repo/annotate/web/mount";
import { clerkAppearance } from "@repo/auth/next";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { env } from "~/env";
import "./globals.css";

export const metadata: Metadata = {
  title: "Habitual — build habits that actually stick",
  description: "A universal habit tracker — gamified & AI-powered.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const content = (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <AnnotateMount />
      </body>
    </html>
  );
  return env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <ClerkProvider appearance={clerkAppearance()} signInUrl="/sign-in" signUpUrl="/sign-up">
      {content}
    </ClerkProvider>
  ) : (
    content
  );
}
