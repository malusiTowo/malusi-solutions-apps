import { describe, expect, it } from "vitest";
import {
  about,
  company,
  copyText,
  faqs,
  findService,
  projects,
  ServiceSlugs,
  services,
  testimonials,
} from ".";

const isPlaceholder = (value: unknown) =>
  typeof value === "object" && value !== null && "kind" in value && value.kind === "placeholder";

describe("content nobody has supplied yet", () => {
  // Real content replaces these one by one. Delete an entry here once Malusi has
  // supplied the text, and the client has agreed to it where that applies.
  it.each([
    [
      "projects",
      projects.flatMap(({ name, client, brief, outcome }) => [name, client, brief, outcome]),
    ],
    ["testimonials", testimonials.flatMap(({ quote, person, role }) => [quote, person, role])],
    ["FAQ answers", faqs.map((faq) => faq.answer)],
    [
      "about",
      [about.story, ...Object.values(about.founder), ...about.facts.map((fact) => fact.value)],
    ],
    ["company", [company.email, company.phone, company.location, company.responseTime]],
  ])("is a labelled placeholder: %s", (_, values) => {
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) {
      expect(isPlaceholder(value)).toBe(true);
      expect(copyText(value)).toMatch(/^\[.+ — to be supplied\]$/);
    }
  });
});

describe("services", () => {
  it("has one page's worth of content for every slug", () => {
    expect(new Set(services.map((service) => service.slug))).toEqual(new Set(ServiceSlugs));
    expect(services).toHaveLength(ServiceSlugs.length);
    for (const project of projects) expect(findService(project.service)).toBeDefined();
  });

  it("finds nothing for a slug it doesn't have", () => {
    for (const slug of ["", "constructor", "__proto__", "Mobile-Apps", undefined]) {
      expect(findService(slug)).toBeUndefined();
    }
  });
});
