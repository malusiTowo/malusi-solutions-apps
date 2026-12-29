import { Array, Order } from "effect";
import { parseContent } from "./parse";
import {
  type Category,
  type CategoryIcon,
  CategoryIcons,
  type Image,
  type Item,
  type Profile,
  type SiteSettings,
} from "./schema";

export interface CategoryWithItems extends Category {
  readonly icon: CategoryIcon;
  readonly items: ReadonlyArray<Item>;
}

/** Validated content, arranged the way pages read it. */
export interface Site {
  readonly settings: SiteSettings;
  readonly profile: Profile;
  /** Visible categories in display order, each with its ordered items. */
  readonly categories: ReadonlyArray<CategoryWithItems>;
  /** Featured items from visible categories, in display order. */
  readonly featured: ReadonlyArray<Item>;
}

/** Entries without an `order` go last, in the order they are written. */
const byOrder = Order.mapInput(
  Order.number,
  ({ order }: { readonly order?: number | undefined }) => order ?? Number.POSITIVE_INFINITY,
);

/** Artwork by position, so that a category which names none still gets a sleeve. */
const iconAt = (position: number): CategoryIcon =>
  CategoryIcons[position % CategoryIcons.length] ?? CategoryIcons[0];

/** Validate the content files and arrange them. Throws a `ContentError` if they are invalid. */
export const buildSite = (source: unknown): Site => {
  const { settings, profile, categories, items } = parseContent(source);
  const ordered = Array.sort(items, byOrder);
  const visible = Array.sort(
    categories.filter((category) => category.visible),
    byOrder,
  ).map((category, position) => ({
    ...category,
    icon: category.icon ?? iconAt(position),
    items: ordered.filter(({ categorySlug }) => categorySlug === category.slug),
  }));
  return {
    settings,
    profile,
    categories: visible,
    featured: visible.flatMap((category) => category.items.filter((item) => item.featured)),
  };
};

export const findCategory = (site: Site, slug: string): CategoryWithItems | undefined =>
  site.categories.find((category) => category.slug === slug);

/** Every picture the site shows. */
export const imagesOf = ({ profile, categories }: Site): ReadonlyArray<Image> =>
  [profile.avatar, ...categories.flatMap(({ items }) => items.map(({ image }) => image))].filter(
    (image) => image !== undefined,
  );
