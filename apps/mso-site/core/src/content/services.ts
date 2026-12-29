export const ServiceSlugs = [
  "mobile-apps",
  "web-apps",
  "ai-automation",
  "bespoke-systems",
] as const;

export type ServiceSlug = (typeof ServiceSlugs)[number];

/**
 * Draft copy. It describes what each category of work is, not what Malusi Solutions
 * has done or promises, and is labelled as a draft wherever it renders.
 */
export interface Service {
  readonly slug: ServiceSlug;
  readonly name: string;
  /** Reads naturally after "I need". */
  readonly noun: string;
  readonly summary: string;
  readonly headline: string;
  readonly intro: string;
  readonly fits: readonly string[];
  readonly includes: readonly { readonly title: string; readonly detail: string }[];
}

export const services: readonly Service[] = [
  {
    slug: "mobile-apps",
    name: "Mobile apps",
    noun: "a mobile app",
    summary:
      "Apps for iOS and Android, for the people who do their work or their buying on a phone.",
    headline: "Put the job in people’s pockets.",
    intro:
      "A mobile app earns its place when people need it often, on the move, or with a phone’s camera, location and notifications to hand.",
    fits: [
      "Your customers or staff do the job from a phone",
      "It has to keep working when the signal drops",
      "Your mobile website no longer does enough",
    ],
    includes: [
      {
        title: "User flows",
        detail: "What people open the app to do, and the shortest way to do it.",
      },
      {
        title: "Interface design",
        detail: "Screens designed for thumbs, small displays and daylight.",
      },
      { title: "iOS and Android build", detail: "One product that behaves properly on both." },
      { title: "Store release", detail: "Listings, review and release to the app stores." },
    ],
  },
  {
    slug: "web-apps",
    name: "Web apps",
    noun: "a web app",
    summary:
      "Portals, dashboards and products that run in a browser, for customers, partners or staff.",
    headline: "Give everyone the same way in.",
    intro:
      "A web app suits work that several people share: they sign in, see what’s current, and get something done without installing anything.",
    fits: [
      "People need to sign in and act, not only read",
      "Several teams depend on the same information",
      "A spreadsheet has quietly become a system",
    ],
    includes: [
      { title: "Roles and access", detail: "Who can see what, and who can change it." },
      { title: "Interface design", detail: "Clear screens for people who use them all day." },
      {
        title: "Application build",
        detail: "The front end, the back end and the data behind them.",
      },
      { title: "Integrations", detail: "Connections to the tools you want to keep." },
    ],
  },
  {
    slug: "ai-automation",
    name: "AI automation",
    noun: "AI automation",
    summary:
      "Reading, sorting and moving information between tools, handled by software with a person in control.",
    headline: "Hand over the repetitive work. Keep the decisions.",
    intro:
      "Some work is mostly reading, sorting and copying. Software can take that on, and pass anything unclear to a person who decides.",
    fits: [
      "Staff copy the same details between tools",
      "Email, forms or documents pile up waiting to be sorted",
      "Answers are buried in files that people search by hand",
    ],
    includes: [
      { title: "Workflow review", detail: "Where the time goes now, step by step." },
      {
        title: "Rules or AI",
        detail: "Plain rules where they’re enough, and AI only where they aren’t.",
      },
      { title: "Integration", detail: "Connected to the inboxes, files and tools already in use." },
      { title: "Human review", detail: "Unclear cases go to a person, with the reason shown." },
    ],
  },
  {
    slug: "bespoke-systems",
    name: "Bespoke systems",
    noun: "a bespoke system",
    summary: "Internal software shaped to a process that off-the-shelf products don’t fit.",
    headline: "Software that fits the way you already work.",
    intro:
      "When a process is particular to your business, bending it to fit a standard product costs more than it saves. A bespoke system starts from the process.",
    fits: [
      "You’ve outgrown the tools you started with",
      "Your process doesn’t match any product you’ve tried",
      "Several disconnected tools need to act as one",
    ],
    includes: [
      { title: "Process mapping", detail: "How the work really happens, exceptions included." },
      { title: "System design", detail: "The data, the rules and who is responsible for what." },
      {
        title: "Build and migration",
        detail: "The new system, with your existing data moved across.",
      },
      { title: "Handover", detail: "Documentation and training for the people who run it." },
    ],
  },
];

const bySlug = new Map<string, Service>(services.map((service) => [service.slug, service]));

export const findService = (slug: string | undefined): Service | undefined =>
  slug === undefined ? undefined : bySlug.get(slug);
