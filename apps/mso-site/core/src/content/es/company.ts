import { placeholder } from "../placeholder";
import type { Company } from "../types";

export const company: Company = {
  name: "Malusi Solutions",
  email: placeholder("Dirección de correo electrónico"),
  phone: placeholder("Número de teléfono"),
  location: placeholder("Ubicación"),
  responseTime: placeholder("Tiempo de respuesta"),
};

export const siteDescription =
  "Apps móviles, aplicaciones web, automatización con IA y sistemas a medida, diseñados y construidos para adaptarse a tu forma de trabajar.";
