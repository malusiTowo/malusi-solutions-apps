import { redirect } from "next/navigation";
import { env } from "~/env";
import { prototypesEnabled } from "~/prototype/gate";

export const dynamic = "force-dynamic";

export default function HomePage() {
  if (prototypesEnabled(env)) redirect("/prototype");
  return (
    <main
      style={{ padding: "4rem 1.5rem", fontFamily: "'Schibsted Grotesk Variable', sans-serif" }}
    >
      <h1>Malusi Solutions</h1>
      <p>This site isn't published yet.</p>
    </main>
  );
}
