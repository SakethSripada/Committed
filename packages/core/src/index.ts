import type { AnalysisOptions, ChangeInput, Decision, LlmProvider } from "./types.js";
import { findSafetyWarnings, isDuplicate } from "./safety.js";
import { heuristicDecision, heuristicPost } from "./heuristic.js";
import { OpenAIProvider } from "./openai-provider.js";

export * from "./types.js";
export { findSafetyWarnings, isDuplicate } from "./safety.js";

function sanitizePost(post: string, input: ChangeInput): string {
  let clean = post.replace(/\s*[—–]\s*/g, ", ").replace(/\s+,/g, ",").replace(/,{2,}/g, ",");
  if (input.repository) {
    const repository = input.repository.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    clean = clean.replace(new RegExp(`\\s+(?:on|in|for)\\s+${repository}`, "gi"), "").replaceAll(input.repository, "the project");
  }
  return clean.trim();
}

export async function analyzeChanges(input: ChangeInput, options: AnalysisOptions = {}, provider?: LlmProvider): Promise<Decision> {
  const minScore = options.minScore ?? 75;
  const warnings = findSafetyWarnings(input);
  if (warnings.length) return { shouldPost: false, score: 0, category: "security-sensitive", reason: "Sensitive content must not be sent or posted", angle: "none", post: null, engine: "heuristic", warnings };

  const llm = provider ?? (options.apiKey ? new OpenAIProvider(options.apiKey, options.model) : undefined);
  let decision;
  let engine: Decision["engine"] = "heuristic";
  try {
    decision = llm ? await llm.decide(input) : heuristicDecision(input);
    if (llm) engine = "openai";
  } catch (error) {
    warnings.push(`AI analysis failed; used local fallback (${error instanceof Error ? error.message : "unknown error"}).`);
    decision = heuristicDecision(input);
  }

  let shouldPost = !decision.sensitive && decision.score >= minScore;
  let post: string | null = null;
  if (shouldPost) {
    try { post = llm ? await llm.generate(input, decision, options.tone ?? "casual-builder", options.customInstructions, options.platform) : heuristicPost(input, decision, options.platform); }
    catch { post = heuristicPost(input, decision, options.platform); warnings.push("AI writing failed; used local fallback."); }
    post = post ? sanitizePost(post, input) : null;
    if (post && isDuplicate(post, input.recentPosts ?? [])) {
      shouldPost = false; post = null; warnings.push("A similar update was posted recently.");
    }
  }
  return { shouldPost, score: decision.score, category: decision.category, reason: shouldPost ? decision.reason : decision.score < minScore ? `${decision.reason}; score is below the ${minScore} threshold` : decision.reason, angle: decision.angle, post, engine, warnings };
}
