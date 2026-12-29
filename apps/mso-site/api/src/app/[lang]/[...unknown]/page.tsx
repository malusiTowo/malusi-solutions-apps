import { notFound } from "next/navigation";

/** Catch leftover paths under a known locale so the branded 404 renders. */
export default function UnknownPath() {
  notFound();
}
