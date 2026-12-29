import { type Copy, placeholder } from "./placeholder";

interface About {
  readonly story: Copy;
  readonly founder: { readonly name: Copy; readonly role: Copy; readonly bio: Copy };
  readonly facts: readonly { readonly label: string; readonly value: Copy }[];
}

export const about: About = {
  story: placeholder(
    "Company story",
    "Why the company exists, who it works with, and what it will and won’t take on.",
  ),
  founder: {
    name: placeholder("Founder name"),
    role: placeholder("Role"),
    bio: placeholder(
      "Founder biography",
      "Background, experience and what clients deal with you on.",
    ),
  },
  facts: [
    { label: "Based in", value: placeholder("Location") },
    { label: "Works with", value: placeholder("Markets and industries") },
    { label: "Languages", value: placeholder("Languages") },
  ],
};
