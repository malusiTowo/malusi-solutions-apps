import { Schema } from "effect";

/**
 * The site's content model. Everything a page renders comes from here, so adding a
 * category is a data change: one `Category` entry plus its `Item` entries.
 */

export const CategoryLayouts = ["grid", "list", "gallery", "links"] as const;
export const CategoryIcons = ["companies", "films", "photography", "music", "hobbies"] as const;
export const ImageAspects = ["3:2", "2:3", "4:5", "1:1", "16:9"] as const;
export const SiteThemes = [
  "metro",
  "daylight",
  "crate",
  "desktop",
  "stretch",
  "mercury",
  "quilt",
  "town",
  "zine",
  "postage",
  "playful",
] as const;

export type CategoryLayout = (typeof CategoryLayouts)[number];
export type CategoryIcon = (typeof CategoryIcons)[number];
export type ImageAspect = (typeof ImageAspects)[number];
export type SiteTheme = (typeof SiteThemes)[number];

const text = (maxLength: number) =>
  Schema.String.pipe(
    Schema.filter((value) => value.trim().length > 0 || "must not be empty"),
    Schema.maxLength(maxLength),
  );

export const Title = text(120);
export const Summary = text(400);
export const Bio = text(4000);

/** Slugs become path segments, so nothing that could alter the path is allowed. */
export const Slug = Schema.String.pipe(
  Schema.maxLength(64),
  Schema.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: () => "must be lowercase words separated by single hyphens",
  }),
);

const SafeProtocols: ReadonlySet<string> = new Set(["https:", "mailto:"]);

/** True for absolute `https:` and `mailto:` URLs; everything else is refused. */
export const isSafeUrl = (value: string): boolean => {
  // The URL parser silently strips whitespace and control characters, so
  // `java\nscript:` would otherwise be judged on a different string than it renders.
  // oxlint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f\\]/.test(value) || !URL.canParse(value)) return false;
  return SafeProtocols.has(new URL(value).protocol);
};

export const SafeUrl = Schema.String.pipe(
  Schema.maxLength(2048),
  Schema.filter((value) => isSafeUrl(value) || "must be an https: or mailto: URL"),
);

/** A root-relative path into `public/`; `//host` and `/\host` would leave the site. */
export const AssetPath = Schema.String.pipe(
  Schema.maxLength(512),
  Schema.pattern(/^\/(?![/\\])[\w\-./]+\.(?:avif|webp|jpe?g|png)$/i, {
    message: () => "must be a root-relative path to an avif, webp, jpg or png file",
  }),
  Schema.filter((value) => !value.includes("..") || "must not contain .."),
);

const imageFields = { alt: text(300), aspect: Schema.Literal(...ImageAspects) };

/** `placeholder` images render as a labelled neutral block until a real file exists. */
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
  icon: Schema.optional(Schema.Literal(...CategoryIcons)),
  layout: Schema.Literal(...CategoryLayouts),
  order: Schema.Int,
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
  featured: Schema.optional(Schema.Boolean),
  order: Schema.optional(Schema.Int),
  links: Schema.optional(Schema.Array(LabelledLink)),
});

export const SiteSettings = Schema.Struct({
  siteUrl: SafeUrl,
  defaultSeo: Seo,
  /** Unset until one of the prototype directions is chosen. */
  theme: Schema.optional(Schema.Literal(...SiteThemes)),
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
