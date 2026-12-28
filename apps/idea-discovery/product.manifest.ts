import { defineProduct } from "@tooling/factory/manifest";

/**
 * What Idea Discovery needs from the outside world.
 *
 * `pnpm factory apply idea-discovery` reads this and provisions a real project in each
 * service. Resource ids land in .factory/state.json; secrets go to Infisical and are
 * materialised into api/.env. Desktop research tool: no mobile surface.
 */
export default defineProduct({
  name: "idea-discovery",
  displayName: "Idea Discovery",
  devPort: 3001,
  surfaces: { api: true, mobile: false },
  services: {
    neon: { region: "aws-eu-west-1", pgVersion: 17 },
    vercel: { framework: "nextjs" },
    sentry: { projects: ["web"], team: "malusi-solutions" },
    posthog: { host: "https://us.i.posthog.com" },
    github: true,
    infisical: true,
    expo: false,
    clerk: true,
    anthropic: true,
  },
});
