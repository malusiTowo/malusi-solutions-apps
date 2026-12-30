import { describe, expect, it } from "vitest";
import { drafts } from "./drafts";
import { contentFor, findService, Locales, ServiceSlugs, siteDescription, uiFor } from "./index";
import { uiEn } from "./ui/en";
import type { Copy, Placeholder } from "./placeholder";
import type { SiteContent } from "./types";

const isPlaceholder = (value: unknown): value is Placeholder =>
  typeof value === "object" && value !== null && "kind" in value && value.kind === "placeholder";

/** Shape-only tree for comparing UI dictionary keys (functions become a sentinel). */
const uiKeyShape = (value: unknown): unknown => {
  if (typeof value === "function") return "__fn__";
  if (value === null || typeof value !== "object") return null;
  if (Array.isArray(value)) return value.map(uiKeyShape);
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, uiKeyShape((value as Record<string, unknown>)[key])]),
  );
};

const copyPaths = (content: SiteContent): readonly { path: string; copy: Copy }[] => {
  const pairs: { path: string; copy: Copy }[] = [];

  const push = (path: string, copy: Copy) => pairs.push({ path, copy });

  push("company.email", content.company.email);
  push("company.phone", content.company.phone);
  push("company.location", content.company.location);
  push("company.responseTime", content.company.responseTime);

  for (const [i, line] of content.about.story.entries()) {
    push(`about.story[${i}]`, line);
  }
  push("about.founder.name", content.about.founder.name);
  push("about.founder.role", content.about.founder.role);
  push("about.founder.bio", content.about.founder.bio);
  for (const [i, fact] of content.about.facts.entries()) {
    push(`about.facts[${i}].value`, fact.value);
  }

  for (const project of content.projects) {
    const base = `projects.${project.id}`;
    push(`${base}.name`, project.name);
    push(`${base}.client`, project.client);
    push(`${base}.brief`, project.brief);
    if (project.outcome !== undefined) push(`${base}.outcome`, project.outcome);
  }

  for (const faq of content.faqs) {
    for (const [i, part] of faq.answer.entries()) {
      push(`faqs.${faq.id}.answer[${i}]`, part);
    }
  }

  for (const testimonial of content.testimonials) {
    const base = `testimonials.${testimonial.id}`;
    push(`${base}.quote`, testimonial.quote);
    push(`${base}.person`, testimonial.person);
    push(`${base}.role`, testimonial.role);
  }

  for (const option of Object.keys(content.budgetLabels)) {
    push(
      `budgetLabels.${option}`,
      content.budgetLabels[option as keyof typeof content.budgetLabels],
    );
  }

  for (const [docKey, doc] of [
    ["privacyPolicy", content.privacyPolicy],
    ["legalNotice", content.legalNotice],
  ] as const) {
    for (const [si, section] of doc.sections.entries()) {
      for (const [bi, part] of section.body.entries()) {
        push(`legal.${docKey}.sections[${si}].body[${bi}]`, part);
      }
    }
  }

  return pairs;
};

const en = contentFor("en");

describe("locale packs", () => {
  it.each(Locales.filter((locale) => locale !== "en"))(
    "contentFor(%s) matches English structure",
    (locale) => {
      const localized = contentFor(locale);
      expect(localized.services.map((s) => s.slug)).toEqual(en.services.map((s) => s.slug));
      expect(localized.projects.map((p) => p.id)).toEqual(en.projects.map((p) => p.id));
      expect(localized.faqs.map((f) => f.id)).toEqual(en.faqs.map((f) => f.id));
      expect(localized.testimonials.map((t) => t.id)).toEqual(en.testimonials.map((t) => t.id));
      expect(localized.processSteps).toHaveLength(en.processSteps.length);
      expect(Object.keys(localized.budgetLabels).sort()).toEqual(
        Object.keys(en.budgetLabels).sort(),
      );
      expect(copyPaths(localized).map((entry) => entry.path)).toEqual(
        copyPaths(en).map((entry) => entry.path),
      );
    },
  );

  it.each(Locales.filter((locale) => locale !== "en"))(
    "uiFor(%s) has the same keys as English",
    (locale) => {
      expect(uiKeyShape(uiFor(locale))).toEqual(uiKeyShape(uiEn));
    },
  );

  it.each(Locales.filter((locale) => locale !== "en"))(
    "placeholders stay placeholders in %s where English uses one",
    (locale) => {
      const localized = contentFor(locale);
      const enByPath = new Map(copyPaths(en).map((entry) => [entry.path, entry.copy]));
      for (const { path, copy } of copyPaths(localized)) {
        const english = enByPath.get(path);
        expect(english, `missing path ${path}`).toBeDefined();
        if (isPlaceholder(english)) {
          expect(isPlaceholder(copy), path).toBe(true);
        }
      }
    },
  );
});

describe("approved English content", () => {
  it("names the founder and shows three projects without outcomes", () => {
    expect(en.about.founder.name).toBe("Malusi Towo");
    expect(en.projects).toHaveLength(3);
    for (const project of en.projects) expect(project.outcome).toBeUndefined();
  });

  it("marks services and process as approved while legal stays draft", () => {
    expect(drafts.services).toBeNull();
    expect(drafts.process).toBeNull();
    expect(drafts.legal?.en).toBe("Draft text, not legal advice");
    expect(drafts.legal?.fr).toBe("Texte provisoire, pas un avis juridique");
    expect(drafts.legal?.es).toBe("Texto provisional, no es asesoramiento jurídico");
    expect(drafts.legal?.zh).toBe("草稿文本，不构成法律意见");
  });

  it("mixes answered and placeholder FAQ parts", () => {
    const cost = en.faqs.find((faq) => faq.id === "cost");
    expect(cost?.answer).toHaveLength(2);
    expect(isPlaceholder(cost?.answer[0])).toBe(false);
    expect(isPlaceholder(cost?.answer[1])).toBe(true);

    const ownership = en.faqs.find((faq) => faq.id === "ownership");
    expect(ownership?.answer).toHaveLength(1);
    expect(isPlaceholder(ownership?.answer[0])).toBe(true);
  });

  it("matches the hero lead for SEO description", () => {
    expect(siteDescription).toBe(uiEn.hero.lead);
  });

  it("keeps contact details and response time as placeholders", () => {
    expect(isPlaceholder(en.company.email)).toBe(true);
    expect(isPlaceholder(en.company.phone)).toBe(true);
    expect(isPlaceholder(en.company.location)).toBe(true);
    expect(isPlaceholder(en.company.responseTime)).toBe(true);
  });

  it("does not mention a day rate or response-time promise in FAQ or UI", () => {
    const blob = [
      ...en.faqs.flatMap((faq) => [faq.question, ...faq.answer.map(String)]),
      uiEn.hero.lead,
      uiEn.contact.pageLead,
      uiEn.closing.text,
    ].join("\n");
    expect(blob.toLowerCase()).not.toMatch(/day rate|réponse sous|within \d+ (hour|day)/i);
  });
});

const assertNoEmptyStrings = (value: unknown, path: string): void => {
  if (typeof value === "function") return;
  if (typeof value === "string") {
    expect(value.trim().length, path).toBeGreaterThan(0);
    return;
  }
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((entry, i) => assertNoEmptyStrings(entry, `${path}[${i}]`));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    assertNoEmptyStrings(child, `${path}.${key}`);
  }
};

describe("dictionary values", () => {
  it.each(Locales)("uiFor(%s) has no empty string leaves", (locale) => {
    assertNoEmptyStrings(uiFor(locale), locale);
  });
});

describe("services", () => {
  it("has one page's worth of content for every slug", () => {
    expect(new Set(en.services.map((service) => service.slug))).toEqual(new Set(ServiceSlugs));
    expect(en.services).toHaveLength(ServiceSlugs.length);
    for (const project of en.projects) expect(findService(project.service)).toBeDefined();
  });

  it("finds nothing for a slug it doesn't have", () => {
    for (const slug of ["", "constructor", "__proto__", "Mobile-Apps", undefined]) {
      expect(findService(slug)).toBeUndefined();
    }
  });
});
