import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Resolve `.js` import specifiers to their `.ts` sources (we use NodeNext-style
  // extensions throughout so the same modules run under Vitest and webpack).
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    };
    return config;
  },
};

export default nextConfig;
