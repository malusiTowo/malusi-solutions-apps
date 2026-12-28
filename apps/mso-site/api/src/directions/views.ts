import type { Service, ServiceSlug } from "@mso-site/core/content";
import type { ComponentType, ReactNode } from "react";
import type { DirectionSlug } from "~/prototype/directions";
import { register } from "./register";
import { stack } from "./stack";
import { studio } from "./studio";

export interface DirectionViews {
  readonly Shell: ComponentType<{ children: ReactNode }>;
  readonly Home: ComponentType;
  readonly ServicePage: ComponentType<{ service: Service }>;
  readonly Contact: ComponentType<{ service: ServiceSlug | undefined }>;
}

export const views: Record<DirectionSlug, DirectionViews> = { register, stack, studio };
