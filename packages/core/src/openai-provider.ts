import OpenAI from "openai";
import type { Category, ChangeInput, LlmDecision, LlmProvider } from "./types.js";

const categories: Category[] = ["feature", "bug-fix", "performance", "refactor", "release", "milestone", "chore", "docs", "dependency", "security-sensitive"];
const principles = `You are the editorial judgment inside Committed. Be conservative. Favor visible features, releases, meaningful fixes, measured performance wins, milestones, and interesting technical decisions. Suppress typo/formatting changes, dependency bumps, WIP, routine refactors, and repeated updates. Never invent users, metrics, impact, or details. Mark anything security-sensitive as sensitive.`;

export class OpenAIProvider implements LlmProvider {
  private client: OpenAI;
  constructor(apiKey: string, private model = "gpt-4.1-mini") { this.client = new OpenAI({ apiKey }); }

  async decide(input: ChangeInput): Promise<LlmDecision> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [{ role: "system", content: principles }, { role: "user", content: JSON.stringify(input) }],
      response_format: { type: "json_schema", json_schema: { name: "committed_decision", strict: true, schema: { type: "object", additionalProperties: false, required: ["score", "category", "reason", "angle", "sensitive"], properties: { score: { type: "integer", minimum: 0, maximum: 100 }, category: { type: "string", enum: categories }, reason: { type: "string" }, angle: { type: "string" }, sensitive: { type: "boolean" } } } } },
    });
    return JSON.parse(response.choices[0]?.message.content || "{}") as LlmDecision;
  }

  async generate(input: ChangeInput, decision: LlmDecision, tone: string, customInstructions?: string): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: "system", content: `Write one authentic build-in-public post under 280 characters in a ${tone} tone. No hashtags unless essential. No hype, fake metrics, corporate language, or invented impact. Never include repository names, branch names, commit hashes, conventional-commit prefixes, or em/en dashes. Use simple punctuation. ${customInstructions ? `Follow these user instructions when they do not conflict with safety or factual accuracy: ${customInstructions}` : ""} Return JSON.` },
        { role: "user", content: JSON.stringify({ input, decision }) },
      ],
      response_format: { type: "json_schema", json_schema: { name: "committed_post", strict: true, schema: { type: "object", additionalProperties: false, required: ["post"], properties: { post: { type: "string", maxLength: 280 } } } } },
    });
    return (JSON.parse(response.choices[0]?.message.content || "{}") as { post: string }).post;
  }
}
