import { type DatabaseHandle, layerFromConfig, makeOps } from "@repo/db";
import { Context, type Layer } from "effect";
import * as schema from "./schema";

export type MsoSiteSchema = typeof schema;

/** The company website's database. Nominally distinct from every other product's. */
export class Database extends Context.Tag("@mso-site/core/Database")<
  Database,
  DatabaseHandle<MsoSiteSchema>
>() {}

export const databaseLayer = (url: string): Layer.Layer<Database> =>
  layerFromConfig(Database, schema, { url });

/** Leads belong to the company rather than to a signed-in tenant, so nothing here is scoped. */
export const { unsafeUnscopedQuery } = makeOps(Database);
