import { placeholder } from "../placeholder";
import type { About } from "../types";

export const about: About = {
  story: [
    "Malusi Solutions desarrolla apps móviles, aplicaciones web, automatización con IA y sistemas a medida para empresas que han superado las herramientas con las que empezaron.",
    placeholder(
      "Con quién trabajas",
      "Con qué tipo de clientes trabaja la empresa y qué acepta o no acepta.",
    ),
  ],
  founder: {
    name: "Malusi Towo",
    role: "Fundador",
    bio: "Malusi es ingeniero de software y diseñador. Trabaja en productos móviles y web desde sus años en Epitech. Es CTO en Eiwie, donde lidera la tecnología detrás de una plataforma para restaurantes y bares, y fundó Malusi Solutions en 2025 para desarrollar software para otras empresas. Trabaja en inglés y en francés.",
  },
  facts: [
    { label: "Con base en", value: placeholder("Ubicación") },
    { label: "Trabaja con", value: placeholder("Mercados y sectores") },
    { label: "Idiomas", value: "Inglés, francés" },
  ],
};
