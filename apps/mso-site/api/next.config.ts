import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The dev indicator would sit on top of the mobile call-to-action bar.
  devIndicators: false,
  // Workspace packages ship raw TypeScript; Next transpiles them.
  transpilePackages: ["@mso-site/core"],
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
