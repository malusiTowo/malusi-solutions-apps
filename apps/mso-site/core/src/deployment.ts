import { Either, ParseResult, Schema } from "effect";
import { EmailAddress } from "./contact/fields";

/**
 * What this deployment is allowed to do, decided from its environment variables.
 *
 * Preview mode needs two things to agree: the `SITE_PREVIEW_MODE` flag and an
 * environment that is known not to be production. Anything else, including a
 * missing `VERCEL_ENV`, is treated as the real site. The real site never pretends:
 * when its configuration is incomplete the form is unavailable, not a demo.
 *
 * A Vercel preview never touches live services unless `SITE_PREVIEW_LIVE_SERVICES`
 * asks for them, because credentials are easily shared with previews by mistake.
 */
export type DeploymentEnv = Readonly<Record<string, string | undefined>>;

const isProduction = (env: DeploymentEnv): boolean => env.VERCEL_ENV === "production";

export const isPreviewMode = (env: DeploymentEnv): boolean =>
  env.SITE_PREVIEW_MODE === "1" &&
  (env.VERCEL_ENV === "preview" || (env.NODE_ENV === "development" && !isProduction(env)));

/** Whether this deployment may use the database, email, Turnstile and analytics it has keys for. */
export const usesLiveServices = (env: DeploymentEnv): boolean =>
  !isPreviewMode(env) && (env.VERCEL_ENV !== "preview" || env.SITE_PREVIEW_LIVE_SERVICES === "1");

/** Only the production deployment belongs in a search index. */
export const isIndexable = isProduction;

const NonEmpty = Schema.Trim.pipe(Schema.minLength(1));

const url = (protocols: readonly string[]) =>
  NonEmpty.pipe(
    Schema.filter((value) => URL.canParse(value) && protocols.includes(new URL(value).protocol)),
  );

/** `name@example.com` or `Name <name@example.com>`. */
const Sender = NonEmpty.pipe(
  Schema.filter((value) => {
    const address = /^[^<>\r\n]+<([^<>]+)>$/.exec(value)?.[1] ?? value;
    return Schema.is(Schema.typeSchema(EmailAddress))(address);
  }),
);

const SiteEnv = Schema.Struct({ NEXT_PUBLIC_SITE_URL: url(["https:"]) });

const LiveContactEnv = Schema.Struct({
  DATABASE_URL: url(["postgres:", "postgresql:"]),
  RESEND_API_KEY: NonEmpty,
  CONTACT_RECIPIENT_EMAIL: EmailAddress,
  CONTACT_FROM_EMAIL: Sender,
  /** Keys the one-way codes that rate limiting uses instead of addresses. */
  CONTACT_HASH_SECRET: NonEmpty.pipe(Schema.minLength(32)),
  /** Vercel Cron sends it to the daily job that deletes old leads. */
  CRON_SECRET: NonEmpty.pipe(Schema.minLength(16)),
  CONTACT_SEND_CONFIRMATION: Schema.optional(Schema.Literal("0", "1")),
  TURNSTILE_SECRET_KEY: Schema.optional(NonEmpty),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: Schema.optional(NonEmpty),
}).pipe(
  Schema.filter((env) =>
    (env.TURNSTILE_SECRET_KEY === undefined) === (env.NEXT_PUBLIC_TURNSTILE_SITE_KEY === undefined)
      ? undefined
      : {
          path: [
            env.TURNSTILE_SECRET_KEY === undefined
              ? "TURNSTILE_SECRET_KEY"
              : "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
          ],
          message: "Turnstile needs both of its keys, or neither.",
        },
  ),
);

export interface ContactConfig {
  readonly databaseUrl: string;
  readonly resendApiKey: string;
  readonly recipient: string;
  readonly sender: string;
  readonly hashSecret: string;
  readonly sendConfirmation: boolean;
  readonly turnstile: { readonly secret: string; readonly siteKey: string } | undefined;
}

export type ContactMode =
  | { readonly kind: "live"; readonly config: ContactConfig }
  | { readonly kind: "preview" }
  /** Off on purpose: `CONTACT_FORM_ENABLED=0`, or a preview that wasn't told what to be. */
  | { readonly kind: "disabled" }
  /** Names of the variables that are missing or malformed. Never their values. */
  | { readonly kind: "misconfigured"; readonly problems: readonly string[] };

/** Empty strings are how dashboards and `.env` files spell "not set". */
const withoutBlanks = (env: DeploymentEnv): DeploymentEnv =>
  Object.fromEntries(Object.entries(env).filter(([, value]) => value?.trim()));

const problemsIn = <A, I>(schema: Schema.Schema<A, I>, env: DeploymentEnv) =>
  Schema.decodeUnknownEither(schema)(withoutBlanks(env), { errors: "all" }).pipe(
    Either.mapLeft((error) => [
      ...new Set(
        ParseResult.ArrayFormatter.formatErrorSync(error).map((issue) => String(issue.path[0])),
      ),
    ]),
  );

export const resolveContactMode = (env: DeploymentEnv): ContactMode => {
  if (env.CONTACT_FORM_ENABLED === "0") return { kind: "disabled" };
  if (isPreviewMode(env)) return { kind: "preview" };
  if (!usesLiveServices(env)) return { kind: "disabled" };
  return Either.match(problemsIn(LiveContactEnv, env), {
    onLeft: (problems): ContactMode => ({ kind: "misconfigured", problems }),
    onRight: (live) => ({
      kind: "live",
      config: {
        databaseUrl: live.DATABASE_URL,
        resendApiKey: live.RESEND_API_KEY,
        recipient: live.CONTACT_RECIPIENT_EMAIL,
        sender: live.CONTACT_FROM_EMAIL,
        hashSecret: live.CONTACT_HASH_SECRET,
        // Confirmations are on by default. Set CONTACT_SEND_CONFIRMATION=0 to switch them off.
        sendConfirmation: live.CONTACT_SEND_CONFIRMATION !== "0",
        turnstile:
          live.TURNSTILE_SECRET_KEY !== undefined &&
          live.NEXT_PUBLIC_TURNSTILE_SITE_KEY !== undefined
            ? { secret: live.TURNSTILE_SECRET_KEY, siteKey: live.NEXT_PUBLIC_TURNSTILE_SITE_KEY }
            : undefined,
      },
    }),
  });
};

/**
 * Stops a production build whose configuration is incomplete, so a half-configured
 * site is never released. `next.config.ts` calls it, and `SKIP_ENV_VALIDATION` does
 * not switch it off.
 */
export const assertProductionReady = (env: DeploymentEnv): void => {
  if (!isProduction(env)) return;
  const site = problemsIn(SiteEnv, env);
  const contact = resolveContactMode(env);
  const problems = [
    ...(Either.isLeft(site) ? site.left : []),
    ...(contact.kind === "misconfigured" ? contact.problems : []),
  ];
  if (problems.length === 0) return;
  throw new Error(
    `Production is missing required configuration, or it is malformed: ${problems.join(", ")}. ` +
      "Set these for the Production environment, or set CONTACT_FORM_ENABLED=0 to publish without the form.",
  );
};
