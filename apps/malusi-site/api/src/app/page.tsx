import Link from "next/link";
import { getContent } from "~/lib/content";
import { prototypesEnabled } from "~/lib/prototypes";

/** Holding page until a direction is chosen and the real home page is built. */
export default function HomePage() {
  return (
    <main className="grid min-h-screen place-content-center gap-[12px] p-[24px]">
      <h1 className="text-[36px] font-semibold tracking-tight">{getContent().profile.name}</h1>
      <p>This site is being designed.</p>
      {prototypesEnabled && (
        <Link href="/prototype" className="justify-self-start text-accent underline">
          Compare the prototype directions
        </Link>
      )}
    </main>
  );
}
