import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native SQLite driver must stay a server-side external dependency.
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
