import type { EmailClient, SendEmailInput, SendEmailResult } from "@repo/email";
import { testDatabaseLayer, type TestDatabase } from "@repo/db/testing";
import { Layer, ManagedRuntime } from "effect";
import { Database, type MsoSiteSchema } from "../db";
import type { ContactConfig, ContactMode } from "../deployment";
import { type ContactAlert, ContactAlerts } from "./alerts";
import { type ContactHandlerOptions, handleContactRequest } from "./handler";
import { contactServices } from "./runtime";
import type { ContactRequest } from "./submission";
import { makeWidgetFailureHandler } from "./widget-failure";

/** Test-only helpers. Nothing on a runtime path may import this file. */

export const SITE = "https://malusi.example";

export const testConfig: ContactConfig = {
  databaseUrl: "postgresql://test@localhost/test",
  resendApiKey: "re_test",
  recipient: "leads@malusi.example",
  sender: "Malusi Solutions <website@malusi.example>",
  hashSecret: "test-hash-secret-that-is-32-chars-long",
  sendConfirmation: false,
  turnstile: undefined,
};

export const validRequest = (patch: Partial<ContactRequest> = {}): ContactRequest => ({
  name: "Thandi Nkosi",
  email: "thandi@example.com",
  company: "",
  service: "",
  budget: "",
  message: "We need a stock app for three shops.",
  consent: true,
  website: "",
  elapsedMs: 12_000,
  submissionId: crypto.randomUUID(),
  ...patch,
});

export const post = (body: unknown, headers: Record<string, string> = {}): Request =>
  new Request(`${SITE}/api/contact`, {
    method: "POST",
    headers: {
      host: "malusi.example",
      origin: SITE,
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.7",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

type SendEmail = (message: SendEmailInput) => Promise<SendEmailResult>;

export const delivered: SendEmail = async () => ({ id: "email_1", error: null, statusCode: null });

/** Fails the way drizzle does: with the parameters in the message. */
const failStatement = () => {
  throw new Error("Failed query: insert … params: thandi@example.com, 203.0.113.7");
};

export const brokenDatabase = (
  database: TestDatabase<MsoSiteSchema>,
): TestDatabase<MsoSiteSchema> => {
  const db = { insert: failStatement, update: failStatement };
  return { ...database, handle: { db, read: db, pool: db } as never };
};

/** The real handler and services over a test database, with email captured. */
export const makeHarness = (
  database: TestDatabase<MsoSiteSchema>,
  options: { send?: SendEmail; config?: Partial<ContactConfig>; mode?: ContactMode } = {},
) => {
  const config = { ...testConfig, ...options.config };
  const alerts: ContactAlert[] = [];
  const attempts: SendEmailInput[] = [];
  const email: EmailClient = {
    resend: undefined as never,
    sendEmail: (message) => {
      attempts.push(message);
      return (options.send ?? delivered)(message);
    },
  };
  const report = (alert: ContactAlert) => void alerts.push(alert);
  const runtime = ManagedRuntime.make(
    contactServices(config, email).pipe(
      Layer.provide(testDatabaseLayer(Database, database)),
      Layer.provideMerge(Layer.succeed(ContactAlerts, report)),
    ),
  );
  let built = 0;
  const handlerOptions: ContactHandlerOptions = {
    mode: options.mode ?? { kind: "live", config },
    report,
    runtime: () => {
      built += 1;
      return runtime;
    },
  };
  return {
    alerts,
    attempts,
    runtimesBuilt: () => built,
    submit: async (request: Request) => {
      const response = await handleContactRequest(request, handlerOptions);
      return { status: response.status, headers: response.headers, body: await response.json() };
    },
    /** Like one server instance: it remembers what it has already reported. */
    reportWidgetFailure: makeWidgetFailureHandler(handlerOptions),
  };
};
