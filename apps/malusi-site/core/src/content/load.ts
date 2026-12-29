import { Data, Effect, ParseResult, Schema } from "effect";
import { SiteContent } from "./schema";

/** Raised when the content files are invalid. Its message lists every problem at once. */
export class ContentError extends Data.TaggedError("ContentError")<{
  readonly issues: ReadonlyArray<string>;
}> {
  override get message(): string {
    return `Invalid site content:\n${this.issues.map((issue) => `  - ${issue}`).join("\n")}`;
  }
}

const duplicates = (values: ReadonlyArray<string>): ReadonlyArray<string> => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

/** Rules that span entries, which a per-entry schema cannot see. */
const crossReferenceIssues = (content: SiteContent): ReadonlyArray<string> => {
  const slugs = new Set(content.categories.map((category) => category.slug));
  return [
    ...duplicates(content.categories.map((category) => category.slug)).map(
      (slug) => `categories: duplicate slug "${slug}"`,
    ),
    ...duplicates(content.items.map((item) => item.id)).map((id) => `items: duplicate id "${id}"`),
    ...content.items
      .filter((item) => !slugs.has(item.categorySlug))
      .map((item) => `items: "${item.id}" references unknown category "${item.categorySlug}"`),
  ];
};

/** Validate raw content. Fails with every issue found, never just the first. */
export const decodeContent = (source: unknown): Effect.Effect<SiteContent, ContentError> =>
  Schema.decodeUnknown(SiteContent)(source, { errors: "all", onExcessProperty: "error" }).pipe(
    Effect.mapError(
      (error) =>
        new ContentError({
          issues: ParseResult.ArrayFormatter.formatErrorSync(error).map(
            (issue) => `${issue.path.map(String).join(".") || "content"}: ${issue.message}`,
          ),
        }),
    ),
    Effect.flatMap((content) => {
      const issues = crossReferenceIssues(content);
      return issues.length > 0 ? new ContentError({ issues }) : Effect.succeed(content);
    }),
  );
