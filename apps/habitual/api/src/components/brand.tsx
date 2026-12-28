import Link from "next/link";

/** The landing page's brand mark, shared by every page that is not the landing page. */
export function BrandMark() {
  return (
    <Link href="/" className="flex items-center gap-3 rounded-2xl">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent">
        <span className="text-lg">✅</span>
      </span>
      <span className="text-xl font-bold">Habitual</span>
    </Link>
  );
}
