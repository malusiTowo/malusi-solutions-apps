import { type DatabaseHandle, layerConfig, makeOps } from "@repo/db";
import { Context, type Layer } from "effect";
import * as schema from "./schema";

/**
 * IdeaDiscovery's database service.
 *
 * The tag lives here rather than in `@repo/db` so it is nominally distinct from
 * every other product's, and so the handle is typed by *this* schema.
 */
export type IdeaDiscoverySchema = typeof schema;

export class Database extends Context.Tag("@idea-discovery/core/Database")<
  Database,
  DatabaseHandle<IdeaDiscoverySchema>
>() {}

/** Reads `DATABASE_URL` at layer-construction time — never at import time. */
export const DatabaseLive: Layer.Layer<Database> = layerConfig(Database, schema);

/** Query helpers bound to this product's tag, so call sites never pass it. */
export const { query, transaction, transactionPromise } = makeOps(Database);
