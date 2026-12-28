/**
 * Production gating. Every check here fails closed: an unknown or missing value means
 * "off", and no flag can switch the dev API on in production or on Vercel.
 */

export interface DevApiEnv {
  readonly NODE_ENV?: string | undefined;
  readonly VERCEL?: string | undefined;
  readonly VERCEL_ENV?: string | undefined;
  /** "1" enables the API under a non-production, non-development NODE_ENV; "0" disables it. */
  readonly ANNOTATE_DEV_API?: string | undefined;
}

const isSet = (value: string | undefined): boolean => value !== undefined && value !== "";

/** True when running on a Vercel build or deployment, whatever NODE_ENV claims. */
export function isHostedDeployment(env: Pick<DevApiEnv, "VERCEL" | "VERCEL_ENV">): boolean {
  return isSet(env.VERCEL) || isSet(env.VERCEL_ENV);
}

/**
 * Whether `/api/dev/annotations` may answer.
 *
 * - never on Vercel, never under `NODE_ENV=production`, never with NODE_ENV unset;
 * - on by default under `next dev` (`NODE_ENV=development`), unless `ANNOTATE_DEV_API=0`;
 * - under any other explicit NODE_ENV (e.g. `test`), only with `ANNOTATE_DEV_API=1`.
 */
export function isDevApiEnabled(env: DevApiEnv): boolean {
  if (isHostedDeployment(env)) return false;
  const nodeEnv = env.NODE_ENV;
  if (nodeEnv === undefined || nodeEnv === "" || nodeEnv === "production") return false;
  if (env.ANNOTATE_DEV_API === "0") return false;
  if (nodeEnv === "development") return true;
  return env.ANNOTATE_DEV_API === "1";
}

/**
 * Whether a dev transform may stamp `data-source` attributes in this environment. The
 * caller adds its own "this is a dev server" check (Next's phase, Metro's `isDev`).
 */
export function isSourceTaggingAllowed(
  env: Pick<DevApiEnv, "NODE_ENV" | "VERCEL" | "VERCEL_ENV">,
): boolean {
  return env.NODE_ENV !== "production" && !isHostedDeployment(env);
}

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPrivateIpv4(host: string): boolean {
  const match = IPV4.exec(host);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return false;
  const [a = -1, b = -1] = octets;
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

function isPrivateIpv6(host: string): boolean {
  const lower = host.toLowerCase();
  if (lower === "::1") return true;
  // fc00::/7 (unique local) and fe80::/10 (link local).
  return /^f[cd][0-9a-f]{0,2}:/.test(lower) || /^fe[89ab][0-9a-f]?:/.test(lower);
}

/** Split a Host header into its hostname, dropping the port and IPv6 brackets. */
export function hostnameFromHostHeader(hostHeader: string): string | undefined {
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed === "") return undefined;
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end === -1) return undefined;
    const rest = trimmed.slice(end + 1);
    if (rest !== "" && !/^:\d{1,5}$/.test(rest)) return undefined;
    return trimmed.slice(1, end);
  }
  const match = /^([a-z0-9.-]+)(?::\d{1,5})?$/.exec(trimmed);
  return match?.[1];
}

/**
 * Whether a request's Host header names this machine or the local network. A DNS
 * rebinding attack reaches the dev server under the attacker's hostname, so anything
 * else is refused. `extraHosts` comes from `ANNOTATE_DEV_HOSTS`.
 */
export function isAllowedDevHost(
  hostHeader: string | null | undefined,
  extraHosts: ReadonlyArray<string> = [],
): boolean {
  if (!hostHeader) return false;
  const host = hostnameFromHostHeader(hostHeader);
  if (host === undefined) return false;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") && host.length > ".local".length) return true;
  if (isPrivateIpv4(host) || isPrivateIpv6(host)) return true;
  return extraHosts.some((extra) => extra.trim().toLowerCase() === host);
}

/** Parse the comma-separated `ANNOTATE_DEV_HOSTS` value. */
export function parseDevHosts(value: string | undefined): ReadonlyArray<string> {
  if (!value) return [];
  return value
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host.length > 0);
}
