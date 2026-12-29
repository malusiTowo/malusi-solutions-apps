/**
 * Stands in for the outside world while the production build runs under test.
 *
 * Loaded with `node --import` before `next start`, it answers the server's own
 * requests to Neon, Resend and Turnstile, and refuses every other one. The site runs
 * exactly the code that ships: nothing in `src/` knows this file exists. Neon's HTTP
 * endpoint is backed by an in-process Postgres with the committed migrations.
 *
 * A small control server lets the tests see what arrived and break one service at a time.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";

const migrations = new URL("../../../core/drizzle/", import.meta.url);
const pg = new PGlite();
for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql"))) {
  await pg.exec(readFileSync(new URL(file, migrations), "utf8"));
}

const state = { emails: [], refused: [], alerts: [], email: "up", database: "up" };

const logError = console.error;
console.error = (...line) => {
  if (String(line[0]).startsWith('{"event":"contact_alert"'))
    state.alerts.push(JSON.parse(line[0]));
  logError(...line);
};

const asText = new Proxy({}, { get: () => (value) => value, has: () => true });
const asGiven = new Proxy({}, { get: () => (value) => String(value), has: () => true });

/** Neon's HTTP protocol: text values in, rows of text values out. */
const answerSql = async ({ query, params }) => {
  const result = await pg.query(query, params, {
    rowMode: "array",
    parsers: asText,
    serializers: asGiven,
  });
  return Response.json({
    command: query.split(" ", 1)[0].toUpperCase(),
    rowCount: result.rows.length || result.affectedRows,
    rowAsArray: true,
    fields: result.fields,
    rows: result.rows,
  });
};

const answerEmail = (request, message) => {
  if (state.email === "down") {
    return Response.json({ name: "internal_server_error", message: "Down" }, { status: 500 });
  }
  const key = request.headers.get("idempotency-key");
  if (!state.emails.some((email) => email.key === key)) state.emails.push({ key, ...message });
  return Response.json({ id: `email_${state.emails.length}` });
};

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const { hostname } = new URL(request.url);
  if (hostname.endsWith("db.test")) {
    if (state.database === "down") throw new TypeError("fetch failed");
    return answerSql(await request.json());
  }
  if (hostname === "api.resend.com") return answerEmail(request, await request.json());
  if (hostname === "challenges.cloudflare.com") {
    const success = (await request.formData()).get("response") === "test-token";
    return Response.json({ success, "error-codes": success ? [] : ["invalid-input-response"] });
  }
  state.refused.push(hostname);
  throw new TypeError(`Unexpected request to ${hostname}`);
};

const actions = {
  "GET /": async () => ({
    emails: state.emails,
    refused: state.refused,
    alerts: state.alerts,
    leads: (await pg.query("select * from contact_leads order by created_at")).rows,
  }),
  "POST /": async (change) => Object.assign(state, change),
};

createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const result = await actions[`${request.method} /`](body === "" ? {} : JSON.parse(body));
  response.setHeader("content-type", "application/json").end(JSON.stringify(result));
}).listen(Number(process.env.E2E_CONTROL_PORT), "127.0.0.1");
