import type { Service } from "../types";

export const services: readonly Service[] = [
  {
    slug: "mobile-apps",
    name: "Applications mobiles",
    noun: "une application mobile",
    summary:
      "Applications pour iOS et Android, pour les personnes qui travaillent ou achètent depuis un téléphone.",
    headline: "Mettez le travail dans la poche des gens.",
    intro:
      "Une application mobile a sa place lorsque les gens en ont besoin souvent, en déplacement, ou avec l'appareil photo, la localisation et les notifications du téléphone à portée de main.",
    fits: [
      "Vos clients ou vos équipes font le travail depuis un téléphone",
      "Il faut que ça continue de fonctionner quand le réseau faiblit",
      "Votre site mobile ne suffit plus",
    ],
    includes: [
      {
        title: "Parcours utilisateur",
        detail:
          "Ce que les gens ouvrent l'app pour faire, et le chemin le plus court pour y arriver.",
      },
      {
        title: "Design d'interface",
        detail: "Des écrans pensés pour le pouce, les petits affichages et la lumière du jour.",
      },
      {
        title: "Build iOS et Android",
        detail: "Un seul produit qui se comporte correctement sur les deux.",
      },
      {
        title: "Publication sur les stores",
        detail: "Fiches, relecture et mise en ligne sur les stores d'applications.",
      },
    ],
  },
  {
    slug: "web-apps",
    name: "Applications web",
    noun: "une application web",
    summary:
      "Portails, tableaux de bord et produits qui tournent dans un navigateur, pour clients, partenaires ou équipes.",
    headline: "Donnez à chacun la même porte d'entrée.",
    intro:
      "Une application web convient au travail partagé : on se connecte, on voit ce qui est à jour et on avance sans rien installer.",
    fits: [
      "Les gens doivent se connecter et agir, pas seulement lire",
      "Plusieurs équipes dépendent des mêmes informations",
      "Un tableur est devenu un système sans qu'on l'ait vraiment décidé",
    ],
    includes: [
      {
        title: "Rôles et accès",
        detail: "Qui peut voir quoi, et qui peut modifier quoi.",
      },
      {
        title: "Design d'interface",
        detail: "Des écrans clairs pour ceux qui les utilisent toute la journée.",
      },
      {
        title: "Développement de l'application",
        detail: "Le front-end, le back-end et les données derrière.",
      },
      {
        title: "Intégrations",
        detail: "Des connexions aux outils que vous souhaitez conserver.",
      },
    ],
  },
  {
    slug: "ai-automation",
    name: "Automatisation par IA",
    noun: "une automatisation par IA",
    summary:
      "Lire, trier et déplacer l'information entre outils, pris en charge par un logiciel avec une personne aux commandes.",
    headline: "Confiez le travail répétitif. Gardez les décisions.",
    intro:
      "Une partie du travail consiste surtout à lire, trier et copier. Un logiciel peut s'en charger et transmettre tout ce qui n'est pas clair à une personne qui décide.",
    fits: [
      "Les équipes recopient les mêmes informations d'un outil à l'autre",
      "Des e-mails, formulaires ou documents s'accumulent en attente de tri",
      "Des réponses sont enfouies dans des fichiers que l'on fouille à la main",
    ],
    includes: [
      {
        title: "Revue des flux",
        detail: "Où part le temps aujourd'hui, étape par étape.",
      },
      {
        title: "Règles ou IA",
        detail:
          "Des règles simples quand elles suffisent, et l'IA seulement quand ce n'est pas le cas.",
      },
      {
        title: "Intégration",
        detail: "Relié aux boîtes mail, fichiers et outils déjà en usage.",
      },
      {
        title: "Revue humaine",
        detail: "Les cas flous vont à une personne, avec la raison affichée.",
      },
    ],
  },
  {
    slug: "bespoke-systems",
    name: "Systèmes sur mesure",
    noun: "un système sur mesure",
    summary:
      "Logiciel interne taillé pour un processus que les produits standards ne couvrent pas.",
    headline: "Un logiciel qui épouse votre façon de travailler.",
    intro:
      "Quand un processus est propre à votre entreprise, le plier pour entrer dans un produit standard coûte plus cher qu'il n'économise. Un système sur mesure part du processus.",
    fits: [
      "Vous avez dépassé les outils avec lesquels vous avez commencé",
      "Votre processus ne correspond à aucun produit que vous avez essayé",
      "Plusieurs outils déconnectés doivent agir comme un seul",
    ],
    includes: [
      {
        title: "Cartographie du processus",
        detail: "Comment le travail se fait vraiment, exceptions comprises.",
      },
      {
        title: "Conception du système",
        detail: "Les données, les règles et qui est responsable de quoi.",
      },
      {
        title: "Réalisation et migration",
        detail: "Le nouveau système, avec vos données existantes transférées.",
      },
      {
        title: "Passation",
        detail: "Documentation et formation pour les personnes qui l'exploitent.",
      },
    ],
  },
];
