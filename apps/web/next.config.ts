import { resolve } from "node:path";
import type { NextConfig } from "next";

const repoRoot = resolve(process.cwd(), "../..");

const nextConfig: NextConfig = {
  outputFileTracingRoot: repoRoot,
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  allowedDevOrigins: ["*.replit.dev", "*.replit.app", "*.janeway.replit.dev"],
};

export default nextConfig;
