import OpenAI from "openai";
import type { Category, ChangeInput, LlmDecision, LlmProvider } from "./types.js";

const categories: Category[] = ["feature", "bug-fix", "performance", "refactor", "release", "milestone", "chore", "docs", "dependency", "security-sensitive"];
const principles = `You are the editorial judgment inside Committed. Be conservative. Favor visible features, releases, meaningful fixes, measured performance wins, milestones, and interesting technical decisions. Suppress typo/formatting changes, dependency bumps, WIP, routine refactors, and repeated updates. Never invent users, metrics, impact, or details. Mark anything security-sensitive as sensitive.`;
const weakOpening = /^(?:just\s+)?(?:shipped|built|excited to|happy to announce|thrilled to)\b/i;
const filler = /\b(?:game[- ]changer|small step|worth sharing|users will love|big things coming)\b/i;

export class OpenAIProvider implements LlmProvider {
  private client: OpenAI;
  constructor(apiKey: string, private model = "gpt-5.4-nano") { this.client = new OpenAI({ apiKey }); }

  async decide(input: ChangeInput): Promise<LlmDecision> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [{ role: "system", content: principles }, { role: "user", content: JSON.stringify(input) }],
      response_format: { type: "json_schema", json_schema: { name: "committed_decision", strict: true, schema: { type: "object", additionalProperties: false, required: ["score", "category", "reason", "angle", "sensitive"], properties: { score: { type: "integer", minimum: 0, maximum: 100 }, category: { type: "string", enum: categories }, reason: { type: "string" }, angle: { type: "string" }, sensitive: { type: "boolean" } } } } },
    });
    return JSON.parse(response.choices[0]?.message.content || "{}") as LlmDecision;
  }

  async generate(input: ChangeInput, decision: LlmDecision, tone: string, customInstructions?: string, platform = "social"): Promise<string> {
    const isLinkedIn = platform === "linkedin";
    const lengthInstruction = isLinkedIn
      ? "Aim for 300 to 900 characters, never exceed 1,200. Use two or three short paragraphs when it improves readability."
      : "Stay under 280 characters. Use one or two short sentences.";
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: "system", content: `You are the final editor for a thoughtful independent builder, not a release-note generator or brand account.

Write exactly three distinct candidate posts, then select the strongest one.

Every candidate must:
- ${lengthInstruction}
- be grounded only in the supplied change data
- communicate the concrete change plus either why it matters, the problem it solves, or the technical idea behind it
- sound natural when read aloud
- use first-person builder voice when it fits, without forcing it
- contain no repository names, branch names, commit hashes, conventional-commit prefixes, em dashes, or en dashes

Reject these patterns:
- opening with "Shipped", "Just shipped", "Built", or "Excited to"
- merely restating the commit title
- "game changer", "small step", "worth sharing", "users will love", or generic progress language
- fake metrics, invented user impact, hype, hashtags, or corporate copy

Prefer a sharp observation or problem as the opening when the evidence supports it. Specific and understated beats clever. ${isLinkedIn ? "For LinkedIn, develop one concrete engineering or product insight rather than stretching a short release note into multiple paragraphs." : ""}

Tone: ${tone}.
${customInstructions ? `User instructions, subordinate to safety and factual accuracy: ${customInstructions}` : ""}

Return JSON only.` },
        { role: "user", content: JSON.stringify({ input, decision }) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "committed_posts",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["candidates", "selectedIndex"],
            properties: {
              candidates: {
                type: "array",
                minItems: 3,
                maxItems: 3,
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["post", "angle"],
                  properties: {
                    post: { type: "string", maxLength: isLinkedIn ? 1200 : 280 },
                    angle: { type: "string" },
                  },
                },
              },
              selectedIndex: { type: "integer", minimum: 0, maximum: 2 },
            },
          },
        },
      },
    });
    const result = JSON.parse(response.choices[0]?.message.content || "{}") as { candidates: Array<{ post: string }>; selectedIndex: number };
    const ordered = [result.candidates[result.selectedIndex], ...result.candidates.filter((_, index) => index !== result.selectedIndex)];
    const selected = ordered.find((candidate) => candidate?.post && !weakOpening.test(candidate.post.trim()) && !filler.test(candidate.post))?.post;
    if (!selected) throw new Error("The writing model returned no usable candidates.");
    return selected;
  }
}
