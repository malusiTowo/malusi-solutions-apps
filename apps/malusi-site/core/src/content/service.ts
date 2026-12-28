import { Array, Context, Data, Effect, Layer, Order } from "effect";
import { siteContentSource } from "./data";
import { type ContentError, decodeContent } from "./load";
import type { Category, Item, Profile, SiteSettings } from "./schema";

export class CategoryNotFound extends Data.TaggedError("CategoryNotFound")<{
  readonly slug: string;
}> {}

export interface CategoryWithItems extends Category {
  readonly items: ReadonlyArray<Item>;
}

export interface ContentService {
  readonly settings: SiteSettings;
  readonly profile: Profile;
  /** Visible categories in display order, each with its ordered items. */
  readonly categories: ReadonlyArray<CategoryWithItems>;
  /** Featured items from visible categories, in display order. */
  readonly featured: ReadonlyArray<Item>;
  readonly category: (slug: string) => Effect.Effect<CategoryWithItems, CategoryNotFound>;
}

export class Content extends Context.Tag("@malusi-site/Content")<Content, ContentService>() {}

const byOrder = Order.mapInput(
  Order.number,
  (entry: { readonly order?: number | undefined }) => entry.order ?? Number.MAX_SAFE_INTEGER,
);

export const makeContent = (source: unknown): Effect.Effect<ContentService, ContentError> =>
  Effect.map(decodeContent(source), ({ settings, profile, categories, items }) => {
    const orderedItems = Array.sort(items, byOrder);
    const visible = Array.sort(
      categories.filter((category) => category.visible),
      byOrder,
    ).map((category) => ({
      ...category,
      items: orderedItems.filter((item) => item.categorySlug === category.slug),
    }));
    const bySlug = new Map(visible.map((category) => [category.slug, category]));
    return {
      settings,
      profile,
      categories: visible,
      featured: visible.flatMap((category) => category.items.filter((item) => item.featured)),
      category: (slug) =>
        Effect.suspend(() => {
          const found = bySlug.get(slug);
          return found ? Effect.succeed(found) : Effect.fail(new CategoryNotFound({ slug }));
        }),
    };
  });

export const ContentLive = Layer.effect(
  Content,
  Effect.suspend(() => makeContent(siteContentSource)),
);
