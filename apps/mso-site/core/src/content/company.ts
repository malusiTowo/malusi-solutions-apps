import { type Copy, placeholder } from "./placeholder";

interface Company {
  readonly name: string;
  /** Shown as contact details, and offered whenever the form can't be used. */
  readonly email: Copy;
  readonly phone: Copy;
  readonly location: Copy;
  /** How soon an enquiry gets a reply. */
  readonly responseTime: Copy;
}

export const company: Company = {
  name: "Malusi Solutions",
  email: placeholder("Email address"),
  phone: placeholder("Phone number"),
  location: placeholder("Location"),
  responseTime: placeholder("Response time"),
};

export const siteDescription =
  "Mobile apps, web apps, AI automation and bespoke systems, made to fit the way you already work.";
