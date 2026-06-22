import { analyzeChanges, type Decision } from "@committed/core";
import { createAdapter, type PublishResult } from "@committed/adapters";
import { loadAutomationSettings } from "@committed/automation";
import { loadConfig, type CommittedConfig } from "./config.js";
import { readRepository } from "./git.js";

export interface RunResult { decision: Decision; publication?: PublishResult; config: CommittedConfig }

export async function runCommitted(overrides: Partial<CommittedConfig> = {}, cwd = process.cwd()): Promise<RunResult> {
  const config = { ...loadConfig(cwd), ...overrides };
  const shared = loadAutomationSettings();
  const input = readRepository(cwd, config.mode);
  const decision = await analyzeChanges(input, { minScore: config.minScore, tone: config.tone, customInstructions: config.customInstructions || shared.customInstructions, apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL });
  let publication: PublishResult | undefined;
  if (decision.shouldPost && decision.post) {
    const provider = config.autoPost ? config.provider : "dry-run";
    publication = await createAdapter(provider).publish(decision.post);
  }
  return { decision, publication, config };
}

export function printResult(result: RunResult): void {
  const { decision, publication, config } = result;
  console.log("\nCOMMITTED / ANALYSIS");
  console.log("────────────────────────────────────────");
  console.log(`Decision   ${decision.shouldPost ? "POST-WORTHY" : "HOLD"}`);
  console.log(`Score      ${decision.score}/100 (threshold ${config.minScore})`);
  console.log(`Category   ${decision.category}`);
  console.log(`Reason     ${decision.reason}`);
  console.log(`Engine     ${decision.engine}`);
  if (decision.post) console.log(`\nPreview\n${decision.post}`);
  if (publication) console.log(`\n${publication.published ? `Published: ${publication.url}` : "Dry run — nothing was published."}`);
  decision.warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
  console.log("");
}
