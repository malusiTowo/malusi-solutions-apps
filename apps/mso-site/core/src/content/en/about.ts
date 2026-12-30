import { placeholder } from "../placeholder";
import type { About } from "../types";

export const about: About = {
  story: [
    "Malusi Solutions builds mobile apps, web apps, AI automation and bespoke systems for businesses that have outgrown the tools they started with.",
    placeholder(
      "Who you work with",
      "Who the company works with, and what it will and won’t take on.",
    ),
  ],
  founder: {
    name: "Malusi Towo",
    role: "Founder",
    bio: "Malusi is a software engineer and designer who has worked on mobile and web products since his Epitech years. He is CTO at Eiwie, where he leads the technology behind a platform for restaurants and bars, and he founded Malusi Solutions in 2025 to build software for other businesses. He works in English and French.",
  },
  facts: [
    { label: "Based in", value: placeholder("Location") },
    { label: "Works with", value: placeholder("Markets and industries") },
    { label: "Languages", value: "English, French" },
  ],
};
