import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Spreadsheet uploads + draft saves go through Server Actions. Vercel caps request bodies at 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  serverExternalPackages: ["exceljs"],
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
