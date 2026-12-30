import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    BANK_BEND_PUBLISHED_RESEARCH: process.env.VERCEL_ENV === "production" ? "1" : "0",
  },
  // Literal paths also match Next's Windows file tracing paths.
  ...(process.env.VERCEL_ENV === "production" ? {
    outputFileTracingExcludes: {
      "/*": ["./data/spots.json", "./data/access-audit.json", "./data/coverage-audit.json"],
    },
  } : {}),
  typescript: {
    tsconfigPath: "tsconfig.web.json",
  },
};

export default nextConfig;
