import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export interface CommittedConfig {
  mode: "commit" | "daily-summary";
  provider: "dry-run" | "x" | "linkedin" | "bluesky";
  autoPost: boolean;
  minScore: number;
  tone: string;
  customInstructions: string;
  platforms: string[];
}

export const defaults: CommittedConfig = { mode: "daily-summary", provider: "dry-run", autoPost: false, minScore: 75, tone: "casual-builder", customInstructions: "", platforms: ["bluesky"] };

export function loadConfig(cwd = process.cwd()): CommittedConfig {
  const path = resolve(cwd, "committed.config.json");
  const file = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  return {
    ...defaults,
    ...file,
    autoPost: process.env.COMMITTED_AUTO_POST ? process.env.COMMITTED_AUTO_POST === "true" : (file.autoPost ?? defaults.autoPost),
    minScore: Number(process.env.COMMITTED_MIN_SCORE ?? file.minScore ?? defaults.minScore),
    provider: process.env.COMMITTED_PROVIDER ?? file.provider ?? defaults.provider,
  } as CommittedConfig;
}

export function initConfig(cwd = process.cwd()): string {
  const path = resolve(cwd, "committed.config.json");
  if (existsSync(path)) throw new Error("committed.config.json already exists.");
  writeFileSync(path, `${JSON.stringify(defaults, null, 2)}\n`);
  return path;
}
