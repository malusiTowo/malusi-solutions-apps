import { createHmac, randomBytes } from "node:crypto";

/** Test-only: sign a body the way Svix does, for a throwaway endpoint secret. */
export const TEST_WEBHOOK_SECRET = `whsec_${randomBytes(24).toString("base64")}`;

export const svixSign = (
  body: string,
  options: { readonly id?: string; readonly at?: number; readonly secret?: string } = {},
): Record<"svix-id" | "svix-timestamp" | "svix-signature", string> => {
  const id = options.id ?? "msg_test";
  const timestamp = String(options.at ?? Math.floor(Date.now() / 1000));
  const key = Buffer.from((options.secret ?? TEST_WEBHOOK_SECRET).replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}` };
};
