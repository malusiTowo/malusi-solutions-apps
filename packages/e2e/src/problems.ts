/**
 * Browser-free core of the zero-error guard: what counts as a problem, how an
 * allowlist entry matches one, and how the failure is reported. Kept free of
 * Playwright runtime imports so Vitest can exercise it directly.
 */

export const ProblemKinds = ["pageerror", "console", "http", "requestfailed"] as const;
export type ProblemKind = (typeof ProblemKinds)[number];

export type Problem =
  | { readonly kind: "pageerror"; readonly message: string; readonly url: string }
  | { readonly kind: "console"; readonly message: string; readonly url: string }
  | {
      readonly kind: "http";
      readonly status: number;
      readonly method: string;
      readonly url: string;
    }
  | {
      readonly kind: "requestfailed";
      readonly failure: string;
      readonly method: string;
      readonly url: string;
    };

/**
 * A narrow, documented exception to the zero-error rule. `pattern` is matched
 * against the message (`pageerror`, `console`), the status code as a string
 * (`http`, e.g. `"503"`), or the failure text (`requestfailed`). A string must
 * match exactly; a RegExp must be anchored with `^…$` so it cannot silently
 * swallow unrelated messages.
 */
export interface AllowedError {
  readonly kind: ProblemKind;
  readonly pattern: string | RegExp;
  /** Exact URL (or exact path + query), or an anchored RegExp. Omit to match any URL. */
  readonly url?: string | RegExp;
  /** Why this is acceptable. Shown in the report whenever the entry is used. */
  readonly reason: string;
}

export class InvalidAllowlistError extends Error {
  override readonly name = "InvalidAllowlistError";
}

const isAnchored = (re: RegExp): boolean =>
  re.source.startsWith("^") && re.source.endsWith("$") && !re.source.endsWith("\\$");

function checkPattern(label: string, index: number, value: string | RegExp): void {
  if (typeof value === "string") {
    if (value.length === 0)
      throw new InvalidAllowlistError(`allowedErrors[${index}].${label} is empty`);
    return;
  }
  if (!(value instanceof RegExp)) {
    throw new InvalidAllowlistError(`allowedErrors[${index}].${label} must be a string or RegExp`);
  }
  if (!isAnchored(value)) {
    throw new InvalidAllowlistError(
      `allowedErrors[${index}].${label} ${String(value)} must be anchored with ^ and $`,
    );
  }
  // `g`/`y` make `test()` stateful through `lastIndex`, so a second identical
  // error would stop matching.
  if (value.global || value.sticky) {
    throw new InvalidAllowlistError(
      `allowedErrors[${index}].${label} ${String(value)} must not use the g or y flag`,
    );
  }
}

/** Throws `InvalidAllowlistError` on the first entry that is not narrow enough. */
export function validateAllowlist(entries: ReadonlyArray<AllowedError>): void {
  if (!Array.isArray(entries)) {
    const hint =
      typeof entries === "object" && entries !== null && "kind" in entries
        ? " (Playwright read a bare list as a [value, options] fixture tuple; use test.use(allowErrors(...)))"
        : "";
    throw new InvalidAllowlistError(`allowedErrors must be an array${hint}`);
  }
  entries.forEach((entry, i) => {
    if (typeof entry !== "object" || entry === null) {
      throw new InvalidAllowlistError(`allowedErrors[${i}] must be an object`);
    }
    if (!(ProblemKinds as ReadonlyArray<string>).includes(entry.kind)) {
      throw new InvalidAllowlistError(`allowedErrors[${i}].kind ${String(entry.kind)} is unknown`);
    }
    checkPattern("pattern", i, entry.pattern);
    if (entry.url !== undefined) checkPattern("url", i, entry.url);
    if (typeof entry.reason !== "string" || entry.reason.trim().length === 0) {
      throw new InvalidAllowlistError(`allowedErrors[${i}] needs a non-empty reason`);
    }
  });
}

const NETWORK_ECHO =
  /^Failed to load resource: (?:net::ERR_[A-Z0-9_]+|the server responded with a status of 5\d\d)(?:\s|$)/;

/**
 * Chrome logs its own console error for every failed or 5xx resource. Those are
 * already recorded by the `requestfailed` and `http` checks, so counting the
 * echo too would double-report them and make `failOnRequestFailed: false`
 * meaningless. 4xx echoes are kept: a missing subresource is a real bug.
 */
export function isNetworkEcho(text: string): boolean {
  return NETWORK_ECHO.test(text);
}

export function problemSubject(problem: Problem): string {
  switch (problem.kind) {
    case "pageerror":
    case "console":
      return problem.message;
    case "http":
      return String(problem.status);
    case "requestfailed":
      return problem.failure;
  }
}

function matchesText(pattern: string | RegExp, text: string): boolean {
  return typeof pattern === "string" ? pattern === text : pattern.test(text);
}

function matchesUrl(pattern: string | RegExp, url: string): boolean {
  if (typeof pattern !== "string") return pattern.test(url);
  if (pattern === url) return true;
  try {
    const parsed = new URL(url);
    return pattern === parsed.pathname + parsed.search;
  } catch {
    return false;
  }
}

export function matchesAllowed(entry: AllowedError, problem: Problem): boolean {
  if (entry.kind !== problem.kind) return false;
  if (!matchesText(entry.pattern, problemSubject(problem))) return false;
  return entry.url === undefined || matchesUrl(entry.url, problem.url);
}

const MAX_TEXT = 500;
const MAX_LISTED = 50;

export function truncate(text: string, max = MAX_TEXT): string {
  return text.length <= max ? text : `${text.slice(0, max)}… (${text.length - max} more chars)`;
}

export function describeProblem(problem: Problem): string {
  switch (problem.kind) {
    case "pageerror":
      return `uncaught page error: ${truncate(problem.message)}\n    at ${truncate(problem.url, 200)}`;
    case "console":
      return `console.error: ${truncate(problem.message)}\n    at ${truncate(problem.url, 200)}`;
    case "http":
      return `HTTP ${problem.status} from ${problem.method} ${truncate(problem.url, 200)}`;
    case "requestfailed":
      return `request failed (${truncate(problem.failure, 200)}): ${problem.method} ${truncate(problem.url, 200)}`;
  }
}

export function formatProblems(problems: ReadonlyArray<Problem>): string {
  const listed = problems.slice(0, MAX_LISTED).map((p, i) => `  ${i + 1}. ${describeProblem(p)}`);
  const more = problems.length > MAX_LISTED ? [`  …and ${problems.length - MAX_LISTED} more`] : [];
  const noun = problems.length === 1 ? "problem" : "problems";
  return [
    `Zero-error guard: ${problems.length} unexpected ${noun} during the test.`,
    ...listed,
    ...more,
    "If one of these is expected, add a narrow `allowedErrors` entry with a reason via test.use().",
  ].join("\n");
}

export class E2EProblemsError extends Error {
  override readonly name = "E2EProblemsError";
  constructor(readonly problems: ReadonlyArray<Problem>) {
    super(formatProblems(problems));
  }
}

export interface CollectorOptions {
  readonly allowedErrors?: ReadonlyArray<AllowedError>;
  /** Count failed requests (aborted, DNS, blocked) as problems. Off by default: reported only. */
  readonly failOnRequestFailed?: boolean;
}

export interface CollectorSnapshot {
  readonly unexpected: ReadonlyArray<Problem>;
  readonly allowed: ReadonlyArray<{ readonly problem: Problem; readonly reason: string }>;
  readonly reported: ReadonlyArray<Problem>;
}

/** Accumulates everything the browser reported during one test. */
export class ErrorCollector {
  readonly #allowed: ReadonlyArray<AllowedError>;
  readonly #failOnRequestFailed: boolean;
  #problems: Problem[] = [];

  constructor(options: CollectorOptions = {}) {
    const allowed = options.allowedErrors ?? [];
    validateAllowlist(allowed);
    this.#allowed = allowed;
    this.#failOnRequestFailed = options.failOnRequestFailed ?? false;
  }

  record(problem: Problem): void {
    this.#problems.push(problem);
  }

  /** Every problem recorded so far, allowed or not. */
  problems(): ReadonlyArray<Problem> {
    return this.#problems;
  }

  snapshot(): CollectorSnapshot {
    const unexpected: Problem[] = [];
    const allowed: { problem: Problem; reason: string }[] = [];
    const reported: Problem[] = [];
    for (const problem of this.#problems) {
      const entry = this.#allowed.find((e) => matchesAllowed(e, problem));
      if (entry) allowed.push({ problem, reason: entry.reason });
      else if (problem.kind === "requestfailed" && !this.#failOnRequestFailed)
        reported.push(problem);
      else unexpected.push(problem);
    }
    return { unexpected, allowed, reported };
  }

  /** Throws `E2EProblemsError` if anything unexpected was recorded. */
  verify(): void {
    const { unexpected } = this.snapshot();
    if (unexpected.length > 0) throw new E2EProblemsError(unexpected);
  }

  reset(): void {
    this.#problems = [];
  }
}
