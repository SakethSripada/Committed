import type { NextConfig } from "next";
import { config } from "dotenv";

config({ path: "../../.env", quiet: true });
process.env.COMMITTED_CONFIG_PATH ??= ".committed/automation.json";

const nextConfig: NextConfig = {
  transpilePackages: ["@committed/core", "@committed/adapters"],
  serverExternalPackages: ["@committed/automation"],
};

export default nextConfig;
