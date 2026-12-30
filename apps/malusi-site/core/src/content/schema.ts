import { Schema } from "effect";

/**
 * The site's content model. Everything a page renders comes from here, so adding a
 * category is a data change: one `Category` entry plus its `Item` entries.
 */

/** `grid` and `gallery` hang pictures in a rack; `list` and `links` print a track list. */
export const CategoryLayouts = ["grid", "list", "gallery", "links"] as const;
/** The artwork, and with it the colours, on a category's sleeve. */
export const CategoryIcons = ["arches", "halves", "aperture", "levels", "flower"] as const;
export const ImageAspects = ["3:2", "2:3", "4:5", "1:1", "16:9"] as const;

export type CategoryLayout = (typeof CategoryLayouts)[number];
export type CategoryIcon = (typeof CategoryIcons)[number];
export type ImageAspect = (typeof ImageAspects)[number];

const text = (maxLength: number) =>
  Schema.String.pipe(
    // Spaces, controls and combining marks alone would render as nothing.
    Schema.filter((value) => /[^\p{C}\p{Z}\p{M}]/u.test(value) || "must not be empty"),
    Schema.maxLength(maxLength),
  );

const oneOf = <Value extends string>(...values: ReadonlyArray<Value>) =>
  Schema.Literal(...values).annotations({
    // One line for the field, instead of one for each value it isn't.
    message: () => ({ message: `must be one of: ${values.join(", ")}`, override: true }),
  });

const Title = text(120);
const Summary = text(400);
const Bio = text(4000);

/**
 * Path segments Next already uses next to `/[category]`, or as metadata routes. A category
 * with one of these fails the build with an opaque InvariantError, so refuse them here.
 */
export const ReservedCategorySlugs = [
  "opengraph-image",
  "twitter-image",
  "icon",
  "apple-icon",
  "favicon",
  "sitemap",
  "robots",
  "manifest",
] as const;

export type ReservedCategorySlug = (typeof ReservedCategorySlugs)[number];

/** Slugs become path segments and anchors, so nothing that could alter a URL is allowed. */
export const Slug = Schema.String.pipe(
  Schema.maxLength(64),
  Schema.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: () => "must be lowercase words separated by single hyphens",
  }),
);

/** An absolute URL with one of the given protocols, and no credentials to disguise its host. */
const isUrl = (protocols: ReadonlyArray<string>) => (value: string) => {
  // The URL parser silently strips whitespace and control characters, so
  // `java\nscript:` would otherwise be judged on a different string than it renders.
  // oxlint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f\\]/.test(value) || !URL.canParse(value)) return false;
  const { protocol, username, password } = new URL(value);
  return protocols.includes(protocol) && username === "" && password === "";
};

const url = (protocols: ReadonlyArray<string>, message: string) =>
  Schema.String.pipe(
    Schema.maxLength(2048),
    Schema.filter((value) => isUrl(protocols)(value) || message),
  );

export const SafeUrl = url(["https:", "mailto:"], "must be an https: or mailto: URL");

/** The site's own address, without a path. */
export const SiteUrl = url(["https:"], "must be an https: URL").pipe(
  Schema.filter(
    (value) => new URL(value).href === `${new URL(value).origin}/` || "must be a bare origin",
  ),
);

/** A root-relative path into `public/`; `//host` and `/\host` would leave the site. */
export const AssetPath = Schema.String.pipe(
  Schema.maxLength(512),
  Schema.pattern(/^\/(?!\/)[\w\-./]+\.(?:avif|webp|jpe?g|png)$/i, {
    message: () => "must be a root-relative path to an avif, webp, jpg or png file",
  }),
  Schema.filter((value) => !/\/\.|\/\//.test(value) || "must not contain dot or empty segments"),
);

const imageFields = { alt: text(300), aspect: oneOf(...ImageAspects) };

/** `placeholder` images render as a neutral block, labelled by `alt`, until a file exists. */
export const Image = Schema.Union(
  Schema.Struct({ kind: Schema.Literal("placeholder"), ...imageFields }),
  Schema.Struct({ kind: Schema.Literal("asset"), src: AssetPath, ...imageFields }),
);

/** `url` stays optional so an unsupplied link can be shown as a label, not a dead href. */
export const LabelledLink = Schema.Struct({ label: Title, url: Schema.optional(SafeUrl) });

export const Seo = Schema.Struct({ title: Title, description: Summary });

export const Profile = Schema.Struct({
  name: Title,
  headline: Summary,
  bio: Bio,
  avatar: Schema.optional(Image),
  socialLinks: Schema.Array(LabelledLink),
});

export const Category = Schema.Struct({
  slug: Slug,
  title: Title,
  description: Summary,
  /** Unset, the artwork follows from the category's position. */
  icon: Schema.optional(oneOf(...CategoryIcons)),
  layout: oneOf(...CategoryLayouts),
  order: Schema.Int,
  /** `false` keeps the category, its page and its items off the site. */
  visible: Schema.Boolean,
  seo: Schema.optional(Seo),
});

export const Item = Schema.Struct({
  id: Slug,
  categorySlug: Slug,
  title: Title,
  summary: Schema.optional(Summary),
  url: Schema.optional(SafeUrl),
  image: Schema.optional(Image),
  tags: Schema.optional(Schema.Array(Title)),
  /** Display text rather than a Date: real entries may only know a year. */
  date: Schema.optional(Title),
  /** Shown on the home page as well. */
  featured: Schema.optional(Schema.Boolean),
  order: Schema.optional(Schema.Int),
  links: Schema.optional(Schema.Array(LabelledLink)),
});

export const SiteSettings = Schema.Struct({
  siteUrl: SiteUrl,
  defaultSeo: Seo,
  theme: Schema.Literal("crate"),
});

export const SiteContent = Schema.Struct({
  settings: SiteSettings,
  profile: Profile,
  categories: Schema.Array(Category),
  items: Schema.Array(Item),
});

export type Image = typeof Image.Type;
export type LabelledLink = typeof LabelledLink.Type;
export type Profile = typeof Profile.Type;
export type Category = typeof Category.Type;
export type Item = typeof Item.Type;
export type SiteSettings = typeof SiteSettings.Type;
export type SiteContent = typeof SiteContent.Type;
/** What the files in `data/` are written against, before validation. */
export type SiteContentSource = typeof SiteContent.Encoded;
