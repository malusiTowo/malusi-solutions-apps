import { Context, Effect } from "effect";

export type AlertKind =
  | "storage_failed"
  | "email_failed"
  | "email_held"
  | "confirmation_failed"
  | "challenge_unavailable"
  | "rate_limiter_unavailable"
  | "misconfigured"
  | "lead_stuck"
  | "retention_failed"
  | "unexpected";

/**
 * A failure someone should look at. Only codes and references belong here: never a
 * field a visitor typed, a network address, or an error message that could quote one.
 */
export interface ContactAlert {
  readonly kind: AlertKind;
  /** A fixed code such as `timeout`, or the names of missing variables. */
  readonly reason?: string;
  /** The submission id, to find the lead in the database. */
  readonly reference?: string;
  /**
   * Page locale when relevant (e.g. storage_failed). Never visitor free text —
   * only a known locale code.
   */
  readonly locale?: string;
  /** Where an unexpected error came from: stack frames without its message. */
  readonly frames?: string;
}

export type ReportAlert = (alert: ContactAlert) => void;

export class ContactAlerts extends Context.Tag("@mso-site/core/ContactAlerts")<
  ContactAlerts,
  ReportAlert
>() {}

export const raise = (alert: ContactAlert): Effect.Effect<void, never, ContactAlerts> =>
  Effect.flatMap(ContactAlerts, (report) => Effect.sync(() => report(alert)));

/** Describe an unexpected error without its message, which can quote user data. */
export const unexpectedAlert = (error: unknown): ContactAlert => {
  if (!(error instanceof Error)) return { kind: "unexpected", reason: typeof error };
  const frames = error.stack?.split("\n").filter((line) => /^\s+at /.test(line));
  return { kind: "unexpected", reason: error.name, frames: frames?.join("\n") ?? "" };
};
