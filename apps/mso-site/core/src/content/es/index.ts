import type { SiteContent } from "../types";
import { about } from "./about";
import { budgetLabels } from "./budgets";
import { company, siteDescription } from "./company";
import { faqs } from "./faqs";
import { legalNotice, privacyPolicy } from "./legal";
import { processSteps } from "./process";
import { services } from "./services";
import { testimonials } from "./testimonials";
import { projects } from "./work";

export const esContent = {
  company,
  siteDescription,
  services,
  projects,
  processSteps,
  about,
  faqs,
  testimonials,
  budgetLabels,
  privacyPolicy,
  legalNotice,
} satisfies SiteContent;
