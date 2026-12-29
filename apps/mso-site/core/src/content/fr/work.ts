import type { Project } from "../types";

export const projects: readonly Project[] = [
  {
    id: "eiwie",
    service: "bespoke-systems",
    name: "Eiwie : une plateforme tout-en-un pour restaurants et bars",
    client: "Expérience du fondateur : CTO chez Eiwie",
    brief:
      "Une application multiplateforme pour restaurants et bars, sur iOS, Android et le web. Elle regroupe réservations, commandes à emporter et en livraison, gestion clientèle, avis et caisse en un seul endroit.",
  },
  {
    id: "kb-corp",
    service: "mobile-apps",
    name: "Applications et sites web pour restaurants chez Kb corp",
    client: "Expérience du fondateur : développeur full stack chez Kb corp",
    brief:
      "Deux applications React Native et deux sites React.js pour le secteur de la restauration, avec des services backend en Meteor.js et GraphQL et une base MongoDB.",
  },
  {
    id: "favourup",
    service: "web-apps",
    name: "Site web Favourup et extension WordPress",
    client: "Expérience du fondateur : développeur web full stack chez Favourup, Londres",
    brief:
      "Améliorations du site Laravel et Vue.js d'une entreprise de mode et cosmétiques, plus une extension WordPress qui mettait en avant les produits clients réalisés sur le site.",
  },
];
