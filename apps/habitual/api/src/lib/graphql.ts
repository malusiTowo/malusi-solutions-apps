import { Either, Schema } from "effect";

/**
 * Browser-side GraphQL for the web app's own pages. Same origin, so the Clerk
 * session cookie travels with every request and the server sees whichever
 * organization is active — the client never names one.
 *
 * Responses are decoded with Effect Schema, so a shape the page does not expect
 * is an error here rather than `undefined` deep in a render.
 */

export class GraphQLRequestError extends Error {
  override readonly name = "GraphQLRequestError";
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message);
  }
}

const ErrorEntry = Schema.Struct({
  message: Schema.String,
  extensions: Schema.optional(Schema.Struct({ code: Schema.optional(Schema.String) })),
});

export const request = async <A, I>(
  data: Schema.Schema<A, I>,
  query: string,
  variables: Readonly<Record<string, unknown>> = {},
): Promise<A> => {
  const response = await fetch("/api/graphql", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body: unknown = await response.json().catch(() => null);
  const decoded = Schema.decodeUnknownEither(
    Schema.Struct({
      data: Schema.optional(Schema.NullOr(Schema.Unknown)),
      errors: Schema.optional(Schema.Array(ErrorEntry)),
    }),
  )(body);
  if (Either.isLeft(decoded)) throw new GraphQLRequestError("Unexpected response", undefined);
  const first = decoded.right.errors?.[0];
  if (first !== undefined) throw new GraphQLRequestError(first.message, first.extensions?.code);
  const result = Schema.decodeUnknownEither(data)(decoded.right.data);
  if (Either.isLeft(result)) throw new GraphQLRequestError("Unexpected response", undefined);
  return result.right;
};
