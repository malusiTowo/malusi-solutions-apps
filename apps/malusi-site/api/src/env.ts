import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/** Validated environment. Import from `~/env` rather than reading `process.env` directly. */
export const env = createEnv({
  shared: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
  },
  server: {
    /** "1" serves `/prototype` in a production build; "0" hides it in development. */
    SITE_PROTOTYPES_ENABLED: z.enum(["0", "1"]).optional(),
  },
  experimental__runtimeEnv: { NODE_ENV: process.env.NODE_ENV },
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
