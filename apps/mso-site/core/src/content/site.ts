import { type Placeholder, placeholder } from "./placeholder";
import type { ServiceSlug } from "./services";

export const company = {
  name: "Malusi Solutions",
  email: placeholder("Email address"),
  phone: placeholder("Phone number"),
  location: placeholder("Location"),
  privacyPolicy: placeholder("Privacy policy"),
} as const;

/** An empty slot for a real project. Only the type of work is known. */
export interface WorkSlot {
  readonly id: string;
  readonly service: ServiceSlug;
  readonly project: Placeholder;
  readonly client: Placeholder;
  readonly brief: Placeholder;
  readonly outcome: Placeholder;
}

const workSlot = (id: string, service: ServiceSlug): WorkSlot => ({
  id,
  service,
  project: placeholder("Project name"),
  client: placeholder("Client name"),
  brief: placeholder("Project summary", "One or two sentences on the problem and what was built."),
  outcome: placeholder("Outcome", "What changed for the client, in their words or yours."),
});

export const work: readonly WorkSlot[] = [
  workSlot("project-1", "ai-automation"),
  workSlot("project-2", "mobile-apps"),
  workSlot("project-3", "web-apps"),
];

export interface ProcessStep {
  readonly name: string;
  readonly detail: string;
}

/** Draft. The spec asks Malusi to supply or confirm the real steps. */
export const processSteps: readonly ProcessStep[] = [
  { name: "Discover", detail: "Agree the problem, who has it, and what a good result looks like." },
  { name: "Design", detail: "Work out the flows and screens before anything is built." },
  { name: "Build", detail: "Develop in small pieces you can open, use and comment on." },
  { name: "Launch", detail: "Test, move the data across and release." },
  { name: "Support", detail: "Fix, adjust and extend it once people rely on it." },
];

export interface Testimonial {
  readonly id: string;
  readonly quote: Placeholder;
  readonly person: Placeholder;
  readonly role: Placeholder;
}

export const testimonials: readonly Testimonial[] = [1, 2].map((n) => ({
  id: `testimonial-${n}`,
  quote: placeholder(
    "Testimonial",
    "Two or three sentences from a client, published with permission.",
  ),
  person: placeholder("Name"),
  role: placeholder("Role and company"),
}));

export interface Faq {
  readonly id: string;
  readonly question: string;
  readonly answer: Placeholder;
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
];
