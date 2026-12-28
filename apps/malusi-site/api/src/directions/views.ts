import type { ContentService, CategoryWithItems } from "@malusi-site/core/content";
import type { ComponentType } from "react";
import type { Direction } from "./directions";
import { EditorialCategory, EditorialHome } from "./editorial/editorial";
import { GalleryCategory, GalleryHome } from "./gallery/gallery";
import { PlayfulCategory, PlayfulHome } from "./playful/playful";

export interface HomeProps {
  readonly content: ContentService;
}

export interface CategoryProps extends HomeProps {
  readonly category: CategoryWithItems;
}

/** A visual direction is two views over the same content. */
export const directionViews: Record<
  Direction,
  { Home: ComponentType<HomeProps>; Category: ComponentType<CategoryProps> }
> = {
  editorial: { Home: EditorialHome, Category: EditorialCategory },
  gallery: { Home: GalleryHome, Category: GalleryCategory },
  playful: { Home: PlayfulHome, Category: PlayfulCategory },
};
