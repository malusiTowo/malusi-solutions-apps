import type { ServiceSlug } from "@mso-site/core/content";

export const navItems = [
  { href: "/services", label: "Services" },
  { href: "/work", label: "Work" },
  { href: "/process", label: "Process" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
] as const;

export const servicePath = (slug: ServiceSlug) => `/services/${slug}`;

/** The contact page, with the service already chosen when there is one. */
export const contactPath = (service?: ServiceSlug) =>
  service === undefined ? "/contact" : `/contact?service=${service}`;
