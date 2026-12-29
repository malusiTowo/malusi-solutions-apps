/**
 * Which deployment is under test: `live` is production with every service faked, and
 * `preview` is a private preview with no secrets.
 */
export const mode = process.env.E2E_MODE === "preview" ? "preview" : "live";

const sitePort = mode === "live" ? 3011 : 3013;
export const controlPort = sitePort + 1;
export const siteUrl = `http://localhost:${sitePort}`;

interface Outside {
  readonly emails: readonly {
    readonly to: string | string[];
    readonly reply_to?: string;
    readonly subject: string;
    readonly html: string;
  }[];
  readonly leads: readonly {
    readonly email: string;
    readonly status: string;
    readonly name?: string;
    readonly service?: string;
    readonly locale?: string | null;
  }[];
  /** The form's alerts, as logged. */
  readonly alerts: readonly { readonly kind: string; readonly reason?: string }[];
  /** Hosts the server tried to reach that no test expects. */
  readonly refused: readonly string[];
}

const control = `http://127.0.0.1:${controlPort}/`;

/** Everything the server has sent out so far. */
export const outside = async (): Promise<Outside> =>
  (await fetch(control)).json() as Promise<Outside>;

/** What concerns one visitor, so tests don't see each other's enquiries. */
export const enquiriesFrom = async (email: string) => {
  const { emails, leads } = await outside();
  return {
    emails: emails.filter((sent) => sent.reply_to === email),
    leads: leads.filter((lead) => lead.email === email),
  };
};

export const setServices = async (change: {
  email?: "up" | "down";
  database?: "up" | "down";
}): Promise<void> => {
  await fetch(control, { method: "POST", body: JSON.stringify(change) });
};
