import { Data, Effect, ParseResult, Schema } from "effect";

const MAX_REPORTED_ISSUES = 20;

/** A payload that does not match its schema. `issues` are `path: message` lines. */
export class AnnotationValidationError extends Data.TaggedError("AnnotationValidationError")<{
  readonly message: string;
  readonly issues: ReadonlyArray<string>;
}> {}

const strict = { errors: "all", onExcessProperty: "error" } as const;

const toValidationError = (error: ParseResult.ParseError): AnnotationValidationError => {
  const issues = ParseResult.ArrayFormatter.formatErrorSync(error)
    .slice(0, MAX_REPORTED_ISSUES)
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`);
  return new AnnotationValidationError({
    message: issues[0] ?? "invalid payload",
    issues,
  });
};

/**
 * Decode untrusted input. Unknown keys fail rather than being dropped, so a payload
 * carrying `__proto__` or a typo'd field is rejected instead of half-accepted.
 */
export const decodeStrict =
  <A, I>(schema: Schema.Schema<A, I, never>) =>
  (input: unknown): Effect.Effect<A, AnnotationValidationError> =>
    Schema.decodeUnknown(schema, strict)(input).pipe(Effect.mapError(toValidationError));

/** Encode a value for the wire or disk, field order fixed by the schema. */
export const encodeStrict =
  <A, I>(schema: Schema.Schema<A, I, never>) =>
  (value: A): Effect.Effect<I, AnnotationValidationError> =>
    Schema.encode(schema, strict)(value).pipe(Effect.mapError(toValidationError));
