import { Schema } from "effect";

/** IdeaDiscovery domain models.
 *
 *  Client-safe by contract: the dashboard imports this through
 *  `@idea-discovery/core/models`, so it must never reach a server dependency. The
 *  Postgres tables mirroring these types live in `../db/schema.ts`, which imports
 *  *from* here and is never imported back. */

export class Item extends Schema.Class<Item>("Item")({
  id: Schema.String,
  userId: Schema.String,
  title: Schema.String,
  createdAt: Schema.DateFromSelf,
  updatedAt: Schema.DateFromSelf,
}) {}

export * from "./discovery";
export * from "./input";
