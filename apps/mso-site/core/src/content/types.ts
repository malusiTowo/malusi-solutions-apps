import type { Copy } from "./placeholder";

export const ServiceSlugs = [
  "mobile-apps",
  "web-apps",
  "ai-automation",
  "bespoke-systems",
] as const;

export type ServiceSlug = (typeof ServiceSlugs)[number];

export interface Service {
  readonly slug: ServiceSlug;
  readonly name: string;
  /** Reads naturally after "I need". */
  readonly noun: string;
  readonly summary: string;
  readonly headline: string;
  readonly intro: string;
  readonly fits: readonly string[];
  readonly includes: readonly { readonly title: string; readonly detail: string }[];
}

export interface ProcessStep {
  readonly name: string;
  readonly summary: string;
  readonly detail: string;
  /** What the client has in hand when the step ends. */
  readonly result: string;
}

export interface Company {
  readonly name: string;
  /** Shown as contact details, and offered whenever the form can't be used. */
  readonly email: Copy;
  readonly phone: Copy;
  readonly location: Copy;
  /** How soon an enquiry gets a reply. */
  readonly responseTime: Copy;
}

export interface About {
  readonly story: readonly Copy[];
  readonly founder: { readonly name: Copy; readonly role: Copy; readonly bio: Copy };
  readonly facts: readonly { readonly label: string; readonly value: Copy }[];
}

/** A project to show. Publish client names and results only with permission. */
export interface Project {
  readonly id: string;
  readonly service: ServiceSlug;
  readonly name: Copy;
  readonly client: Copy;
  readonly brief: Copy;
  readonly outcome?: Copy;
}

export interface Faq {
  readonly id: string;
  readonly question: string;
  readonly answer: readonly Copy[];
}

/** Published with the client's permission only. */
export interface Testimonial {
  readonly id: string;
  readonly quote: Copy;
  readonly person: Copy;
  readonly role: Copy;
}

export const BudgetOptions = ["unsure", "range-1", "range-2", "range-3"] as const;
export type BudgetOption = (typeof BudgetOptions)[number];

export interface LegalSection {
  readonly heading: string;
  readonly body: readonly Copy[];
}

export interface LegalDocument {
  readonly title: string;
  readonly sections: readonly LegalSection[];
}

export interface SiteContent {
  readonly company: Company;
  readonly siteDescription: string;
  readonly services: readonly Service[];
  readonly projects: readonly Project[];
  readonly processSteps: readonly ProcessStep[];
  readonly about: About;
  readonly faqs: readonly Faq[];
  readonly testimonials: readonly Testimonial[];
  readonly budgetLabels: Readonly<Record<BudgetOption, Copy>>;
  readonly privacyPolicy: LegalDocument;
  readonly legalNotice: LegalDocument;
}
