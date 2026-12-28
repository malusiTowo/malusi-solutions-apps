import { env } from "~/env";

/** Prototypes, and the notes overlay with them, exist only in dev or when opted in. */
export const prototypesEnabled =
  env.SITE_PROTOTYPES_ENABLED === "1" ||
  (env.NODE_ENV === "development" && env.SITE_PROTOTYPES_ENABLED !== "0");
