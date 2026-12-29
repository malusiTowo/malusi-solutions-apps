import type { ProcessStep } from "../types";

export const processSteps: readonly ProcessStep[] = [
  {
    name: "Découverte",
    summary:
      "Mettre d'accord le problème, qui le vit, et à quoi ressemble un bon résultat.",
    detail:
      "Nous échangeons avec les personnes qui font le travail, examinons les outils qu'elles utilisent aujourd'hui et notons ce qui doit changer.",
    result: "Un court brief sur lequel vous pouvez dire oui ou non",
  },
  {
    name: "Conception",
    summary: "Définir les parcours et les écrans avant toute réalisation.",
    detail:
      "Les tâches principales deviennent des écrans que vous pouvez parcourir en cliquant, afin que les problèmes apparaissent tant qu'ils restent peu coûteux à corriger.",
    result: "Une maquette cliquable des tâches principales",
  },
  {
    name: "Réalisation",
    summary: "Développer par petits morceaux que vous pouvez ouvrir, utiliser et commenter.",
    detail:
      "Chaque morceau est accessible pour que vous puissiez l'essayer. Ce que vous constatez influence ce qui sera construit ensuite.",
    result: "Un logiciel fonctionnel, morceau par morceau",
  },
  {
    name: "Lancement",
    summary: "Tester, migrer les données et mettre en production.",
    detail:
      "Les données existantes sont migrées et vérifiées, les personnes qui vont l'exploiter sont formées, et la mise en production prévoit un retour en arrière.",
    result: "Le système terminé, en ligne",
  },
  {
    name: "Support",
    summary: "Corriger, ajuster et faire évoluer une fois que les équipes s'y fient.",
    detail:
      "L'usage réel enseigne toujours quelque chose. Les changements sont convenus, testés et déployés de la même manière.",
    result: "Un système qui suit le rythme du travail",
  },
];