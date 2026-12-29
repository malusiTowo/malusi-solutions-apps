import { type Copy, placeholder } from "./placeholder";
import type { ServiceSlug } from "./services";

/** A project to show. Publish client names and results only with permission. */
export interface Project {
  readonly id: string;
  readonly service: ServiceSlug;
  readonly name: Copy;
  readonly client: Copy;
  readonly brief: Copy;
  readonly outcome: Copy;
}

const emptyProject = (id: string, service: ServiceSlug): Project => ({
  id,
  service,
  name: placeholder("Project name"),
  client: placeholder("Client name"),
  brief: placeholder("Project summary", "One or two sentences on the problem and what was built."),
  outcome: placeholder("Outcome", "What changed for the client, in their words or yours."),
});

export const projects: readonly Project[] = [
  emptyProject("project-1", "ai-automation"),
  emptyProject("project-2", "mobile-apps"),
  emptyProject("project-3", "web-apps"),
];
