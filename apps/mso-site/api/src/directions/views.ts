import type { Service, ServiceSlug } from "@mso-site/core/content";
import type { ComponentType, ReactNode } from "react";
import type { DirectionSlug } from "~/prototype/directions";
import { horizon } from "./horizon";
import { playset } from "./playset";
import { poster } from "./poster";
import { register } from "./register";
import { signal } from "./signal";
import { stack } from "./stack";
import { still } from "./still";
import { studio } from "./studio";

export interface DirectionViews {
  readonly Shell: ComponentType<{ children: ReactNode }>;
  readonly Home: ComponentType;
  readonly ServicePage: ComponentType<{ service: Service }>;
  readonly Contact: ComponentType<{ service: ServiceSlug | undefined }>;
}

export const views: Record<DirectionSlug, DirectionViews> = {
  register,
  stack,
  studio,
  poster,
  still,
  playset,
  signal,
  horizon,
};
