import type { ContentService, CategoryWithItems } from "@malusi-site/core/content";
import type { ComponentType } from "react";
import type { Direction } from "./directions";

export interface HomeProps {
  readonly content: ContentService;
}

export interface CategoryProps extends HomeProps {
  readonly category: CategoryWithItems;
}

/** A visual direction is two views over the same content. */
export interface DirectionView {
  readonly Home: ComponentType<HomeProps>;
  readonly Category: ComponentType<CategoryProps>;
}

/** Loaded one at a time, so opening a direction does not pull in the other ten. */
const loaders: Record<Direction, () => Promise<DirectionView>> = {
  metro: () =>
    import("./metro/metro").then((m) => ({ Home: m.MetroHome, Category: m.MetroCategory })),
  daylight: () =>
    import("./daylight/daylight").then((m) => ({
      Home: m.DaylightHome,
      Category: m.DaylightCategory,
    })),
  crate: () =>
    import("./crate/crate").then((m) => ({ Home: m.CrateHome, Category: m.CrateCategory })),
  desktop: () =>
    import("./desktop/desktop").then((m) => ({ Home: m.DesktopHome, Category: m.DesktopCategory })),
  stretch: () =>
    import("./stretch/stretch").then((m) => ({ Home: m.StretchHome, Category: m.StretchCategory })),
  mercury: () =>
    import("./mercury/mercury").then((m) => ({ Home: m.MercuryHome, Category: m.MercuryCategory })),
  quilt: () =>
    import("./quilt/quilt").then((m) => ({ Home: m.QuiltHome, Category: m.QuiltCategory })),
  town: () => import("./town/town").then((m) => ({ Home: m.TownHome, Category: m.TownCategory })),
  zine: () => import("./zine/zine").then((m) => ({ Home: m.ZineHome, Category: m.ZineCategory })),
  postage: () =>
    import("./postage/postage").then((m) => ({ Home: m.PostageHome, Category: m.PostageCategory })),
  playful: () =>
    import("./playful/playful").then((m) => ({ Home: m.PlayfulHome, Category: m.PlayfulCategory })),
};

export const loadView = (direction: Direction): Promise<DirectionView> => loaders[direction]();
