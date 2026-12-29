import { createEnv } from "@t3-oss/env-nextjs";
import { Schema } from "effect";

/**
 * Validated environment for @mso-site/api. The prototype needs no secrets.
 *
 * Import from `~/env` rather than reading `process.env` directly.
 */
export const env = createEnv({
  shared: {
    NODE_ENV: Schema.standardSchemaV1(Schema.UndefinedOr(Schema.String)),
  },
  server: {
    /** "1" serves /prototype in a production build. Local dev always serves it. */
    SITE_PROTOTYPES_ENABLED: Schema.standardSchemaV1(Schema.UndefinedOr(Schema.String)),
  },
  experimental__runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
  },
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
