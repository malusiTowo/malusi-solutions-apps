import { headers } from "next/headers";

/**
 * The origin this request was served on. Only used to recognise our own absolute
 * URLs in a `redirect_url` — anything resolved against it is reduced to a path, so
 * a forged Host header can at most send a user to a path on the host they are on.
 */
export const requestOrigin = async (): Promise<string | undefined> => {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (!host) return undefined;
  const proto = list.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto.split(",")[0]?.trim() ?? "https"}://${host.split(",")[0]?.trim() ?? host}`;
};
