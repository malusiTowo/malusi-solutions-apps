import type { Project } from "../types";

export const projects: readonly Project[] = [
  {
    id: "eiwie",
    service: "bespoke-systems",
    name: "Eiwie: una plataforma todo en uno para restaurantes y bares",
    client: "Experiencia del fundador: CTO en Eiwie",
    brief:
      "Una aplicación multiplataforma para restaurantes y bares, en iOS, Android y la web. Reúne reservas, pedidos para llevar y a domicilio, gestión de clientes, reseñas y un TPV en un solo lugar.",
  },
  {
    id: "kb-corp",
    service: "mobile-apps",
    name: "Apps y sitios web para restaurantes en Kb corp",
    client: "Experiencia del fundador: desarrollador full stack en Kb corp",
    brief:
      "Dos apps React Native y dos sitios React.js para el sector de la restauración, con servicios backend en Meteor.js y GraphQL y una base de datos MongoDB.",
  },
  {
    id: "favourup",
    service: "web-apps",
    name: "Sitio web de Favourup y plugin de WordPress",
    client: "Experiencia del fundador: desarrollador web full stack en Favourup, Londres",
    brief:
      "Mejoras del sitio Laravel y Vue.js de una empresa de moda y cosmética, más un plugin de WordPress que mostraba productos de clientes creados en el sitio.",
  },
];
