import { Either, ParseResult, Schema } from "effect";
import { ReservedCategorySlugs, SiteContent } from "./schema";

/** Raised when the content files are invalid. Its message lists every problem at once. */
export class ContentError extends Error {
  override readonly name = "ContentError";

  constructor(issues: ReadonlyArray<string>) {
    super(`Invalid site content:\n${issues.map((issue) => `  - ${issue}`).join("\n")}`);
  }
}

const duplicates = (values: ReadonlyArray<string>): ReadonlyArray<string> => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

const reserved = new Set<string>(ReservedCategorySlugs);

/** Rules that span entries, which a per-entry schema cannot see. */
const crossReferenceIssues = ({ categories, items }: SiteContent): ReadonlyArray<string> => {
  const slugs = categories.map(({ slug }) => slug);
  return [
    ...duplicates(slugs).map((slug) => `categories: duplicate slug "${slug}"`),
    ...slugs
      .filter((slug) => reserved.has(slug))
      .map((slug) => `categories: "${slug}" is reserved for a Next.js route`),
    ...duplicates(items.map(({ id }) => id)).map((id) => `items: duplicate id "${id}"`),
    ...items
      .filter(({ categorySlug }) => !slugs.includes(categorySlug))
      .map(
        ({ id, categorySlug }) => `items: "${id}" references unknown category "${categorySlug}"`,
      ),
  ];
};

/** Validate raw content. Throws a `ContentError` naming every issue, never just the first. */
export const parseContent = (source: unknown): SiteContent => {
  const content = Schema.decodeUnknownEither(SiteContent)(source, {
    errors: "all",
    onExcessProperty: "error",
  }).pipe(
    Either.getOrThrowWith(
      (error) =>
        new ContentError(
          ParseResult.ArrayFormatter.formatErrorSync(error).map(
            ({ path, message }) => `${path.map(String).join(".") || "content"}: ${message}`,
          ),
        ),
    ),
  );
  const issues = crossReferenceIssues(content);
  if (issues.length > 0) throw new ContentError(issues);
  return content;
};
