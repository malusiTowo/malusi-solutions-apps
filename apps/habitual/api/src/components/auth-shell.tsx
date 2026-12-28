import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "./brand";

/** Layout for sign-in and sign-up: the brand, a heading, then Clerk's form. */
export function AuthShell(props: {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[28rem] flex-col items-center justify-center gap-8 px-6 py-16">
      <BrandMark />
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-extrabold text-balance">{props.title}</h1>
        <p className="text-muted-foreground">{props.description}</p>
      </div>
      {props.children}
    </main>
  );
}

/** What a deployment without Clerk keys shows instead of a form that cannot work. */
export function AuthNotConfigured() {
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-base">Sign-in isn&apos;t set up here yet</CardTitle>
        <CardDescription>
          This deployment has no Clerk keys. Add them with <code>pnpm factory sync habitual</code>{" "}
          and redeploy.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild variant="outline" className="w-full">
          <Link href="/">Back to Habitual</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
