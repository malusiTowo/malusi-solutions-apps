import type { Item } from "@malusi-site/core/content";

export const categoryPath = (slug: string) => `/${slug}`;

/** An item lives on its category's page. */
export const itemPath = ({ categorySlug, id }: Item) => `${categoryPath(categorySlug)}#${id}`;
