import { placeholder } from "../placeholder";
import type { Faq } from "../types";

export const faqs: readonly Faq[] = [
  {
    id: "cost",
    question: "How much does a project cost?",
    answer: [
      "Every project is priced after a first conversation, once the scope is clear. What moves the price is how many screens and user types there are, the integrations needed, and whether existing data has to be moved.",
      placeholder("Pricing model", "How pricing works beyond the first conversation."),
    ],
  },
  {
    id: "time",
    question: "How long does it take?",
    answer: [
      "It depends on the scope. After the discovery step you'll get a plan with milestones, and you'll be able to try working pieces along the way.",
      placeholder("Typical timelines", "What decides the timeline in more detail."),
    ],
  },
  {
    id: "existing",
    question: "Can you work with the systems we already have?",
    answer: [
      "Yes, where it makes sense. Existing tools and data are looked at during discovery, and the new software connects to what you want to keep.",
    ],
  },
  {
    id: "ownership",
    question: "Who owns the code when it's finished?",
    answer: [
      placeholder(
        "Ownership and licences",
        "Ownership, licences and access to accounts and stores.",
      ),
    ],
  },
  {
    id: "after",
    question: "What happens after launch?",
    answer: [placeholder("Support after launch", "The support offered after launch.")],
  },
  {
    id: "start",
    question: "What do you need from us to start?",
    answer: [
      "A short description of the problem, the people who do the work today, and someone who can make decisions. Half an idea is a fine place to start.",
    ],
  },
];
