import { placeholder } from "../placeholder";
import type { About } from "../types";

export const about: About = {
  story: [
    "Malusi Solutions conçoit des applications mobiles, des applications web, de l'automatisation par IA et des systèmes sur mesure pour les entreprises qui ont dépassé les outils avec lesquels elles ont démarré.",
    placeholder(
      "Avec qui vous travaillez",
      "Les types de clients avec lesquels l'entreprise travaille, et ce qu'elle accepte ou refuse de prendre en charge.",
    ),
  ],
  founder: {
    name: "Malusi Towo",
    role: "Fondateur",
    bio: "Malusi est ingénieur logiciel et designer. Il travaille sur des produits mobiles et web depuis ses années à Epitech. Il est CTO chez Eiwie, où il dirige la technologie d'une plateforme pour restaurants et bars, et il a fondé Malusi Solutions en 2025 pour concevoir des logiciels pour d'autres entreprises. Il travaille en anglais et en français.",
  },
  facts: [
    { label: "Basé à", value: placeholder("Lieu") },
    { label: "Travaille avec", value: placeholder("Marchés et secteurs") },
    { label: "Langues", value: "Anglais, français" },
  ],
};
