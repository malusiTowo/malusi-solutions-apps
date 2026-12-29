import { placeholder } from "../placeholder";
import type { Company } from "../types";

export const company: Company = {
  name: "Malusi Solutions",
  email: placeholder("Adresse e-mail"),
  phone: placeholder("Numéro de téléphone"),
  location: placeholder("Lieu"),
  responseTime: placeholder("Délai de réponse"),
};

export const siteDescription =
  "Applications mobiles, applications web, automatisation par IA et systèmes sur mesure, conçus et réalisés pour s'adapter à votre façon de travailler.";
