import type { Project } from "../types";

export const projects: readonly Project[] = [
  {
    id: "eiwie",
    service: "bespoke-systems",
    name: "Eiwie: an all-in-one platform for restaurants and bars",
    client: "Founder's experience: CTO at Eiwie",
    brief:
      "A multiplatform app for restaurants and bars, on iOS, Android and the web. It brings reservations, take-away and delivery orders, customer management, reviews and a point-of-sale till into one place.",
  },
  {
    id: "kb-corp",
    service: "mobile-apps",
    name: "Restaurant apps and websites at Kb corp",
    client: "Founder's experience: full stack developer at Kb corp",
    brief:
      "Two React Native apps and two React.js websites for the restaurant sector, with backend services in Meteor.js and GraphQL and a MongoDB database.",
  },
  {
    id: "favourup",
    service: "web-apps",
    name: "Favourup website and WordPress plugin",
    client: "Founder's experience: full stack web developer at Favourup, London",
    brief:
      "Improvements to a fashion and cosmetics company's Laravel and Vue.js website, plus a WordPress plugin that showcased client products made on the site.",
  },
];
