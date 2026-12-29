import { placeholder } from "../placeholder";
import type { Faq } from "../types";

export const faqs: readonly Faq[] = [
  {
    id: "cost",
    question: "Combien coûte un projet ?",
    answer: [
      "Chaque projet est chiffré après une première conversation, une fois le périmètre clarifié. Le prix dépend du nombre d'écrans et de types d'utilisateurs, des intégrations nécessaires et de la migration éventuelle de données existantes.",
      placeholder(
        "Modèle de tarification",
        "Comment la tarification fonctionne au-delà de la première conversation.",
      ),
    ],
  },
  {
    id: "time",
    question: "Combien de temps cela prend-il ?",
    answer: [
      "Cela dépend du périmètre. Après l'étape de découverte, vous recevrez un plan avec des jalons, et vous pourrez essayer des morceaux fonctionnels au fil de l'eau.",
      placeholder(
        "Durées habituelles",
        "Ce qui détermine le calendrier plus en détail.",
      ),
    ],
  },
  {
    id: "existing",
    question: "Pouvez-vous travailler avec les systèmes que nous avons déjà ?",
    answer: [
      "Oui, lorsque cela a du sens. Les outils et données existants sont examinés pendant la découverte, et le nouveau logiciel se connecte à ce que vous souhaitez conserver.",
    ],
  },
  {
    id: "ownership",
    question: "À qui appartient le code une fois terminé ?",
    answer: [
      placeholder(
        "Propriété et licences",
        "Propriété, licences et accès aux comptes et aux stores.",
      ),
    ],
  },
  {
    id: "after",
    question: "Que se passe-t-il après le lancement ?",
    answer: [
      placeholder(
        "Support après le lancement",
        "Le support proposé après le lancement.",
      ),
    ],
  },
  {
    id: "start",
    question: "De quoi avez-vous besoin de notre part pour commencer ?",
    answer: [
      "Une courte description du problème, les personnes qui font le travail aujourd'hui, et quelqu'un qui peut trancher. Une ébauche d'idée est un très bon point de départ.",
    ],
  },
];