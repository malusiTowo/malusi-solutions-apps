import { type Copy, placeholder } from "./placeholder";

export interface Faq {
  readonly id: string;
  readonly question: string;
  readonly answer: Copy;
}

/** The questions are common to any software project. The answers are Malusi's to give. */
export const faqs: readonly Faq[] = [
  {
    id: "cost",
    question: "How much does a project cost?",
    answer: placeholder("Answer", "How pricing works and what moves it up or down."),
  },
  {
    id: "time",
    question: "How long does it take?",
    answer: placeholder("Answer", "What decides the timeline and when there's something to try."),
  },
  {
    id: "existing",
    question: "Can you work with the systems we already have?",
    answer: placeholder("Answer", "How existing tools and data are handled."),
  },
  {
    id: "ownership",
    question: "Who owns the code when it's finished?",
    answer: placeholder("Answer", "Ownership, licences and access to the accounts."),
  },
  {
    id: "after",
    question: "What happens after launch?",
    answer: placeholder("Answer", "The support on offer and how to ask for changes."),
  },
  {
    id: "start",
    question: "What do you need from us to start?",
    answer: placeholder("Answer", "Who should be involved and what to have ready."),
  },
];
