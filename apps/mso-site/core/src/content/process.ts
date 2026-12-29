export interface ProcessStep {
  readonly name: string;
  readonly summary: string;
  readonly detail: string;
  /** What the client has in hand when the step ends. */
  readonly result: string;
}

/** Draft. The spec asks Malusi to supply or confirm the real steps. */
export const processSteps: readonly ProcessStep[] = [
  {
    name: "Discover",
    summary: "Agree the problem, who has it, and what a good result looks like.",
    detail:
      "We talk to the people who do the work, look at the tools they use now, and write down what has to change.",
    result: "A short brief you can say yes or no to",
  },
  {
    name: "Design",
    summary: "Work out the flows and screens before anything is built.",
    detail:
      "The main tasks become screens you can click through, so problems show up while they are cheap to fix.",
    result: "A clickable design of the main tasks",
  },
  {
    name: "Build",
    summary: "Develop in small pieces you can open, use and comment on.",
    detail: "Each piece goes somewhere you can try it. What you find changes what gets built next.",
    result: "Working software, piece by piece",
  },
  {
    name: "Launch",
    summary: "Test, move the data across and release.",
    detail:
      "Existing data is moved and checked, the people who will run it are shown how, and the release has a way back.",
    result: "The finished system, live",
  },
  {
    name: "Support",
    summary: "Fix, adjust and extend it once people rely on it.",
    detail:
      "Real use always teaches something. Changes are agreed, tried and released the same way.",
    result: "A system that keeps up with the work",
  },
];
