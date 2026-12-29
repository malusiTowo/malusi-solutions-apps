/** Every public page and its main heading. */
export const pages = [
  { path: "/", heading: "Let’s build the thing your work is missing." },
  { path: "/services", heading: "Four kinds of thing we make." },
  { path: "/services/mobile-apps", heading: "Put the job in people’s pockets." },
  { path: "/services/web-apps", heading: "Give everyone the same way in." },
  {
    path: "/services/ai-automation",
    heading: "Hand over the repetitive work. Keep the decisions.",
  },
  { path: "/services/bespoke-systems", heading: "Software that fits the way you already work." },
  { path: "/work", heading: "Selected work." },
  { path: "/process", heading: "How we play it, step by step." },
  { path: "/about", heading: "Who you’d be building with." },
  { path: "/faq", heading: "Good questions." },
  { path: "/contact", heading: "What are we building?" },
  { path: "/privacy", heading: "Privacy policy" },
  { path: "/legal", heading: "Legal notice" },
] as const;
