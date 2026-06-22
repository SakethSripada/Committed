import type { Category, ChangeInput, LlmDecision } from "./types.js";
import { inputText } from "./safety.js";

const rules: Array<{ category: Category; pattern: RegExp; score: number; reason: string }> = [
  { category: "release", pattern: /\b(release|v?\d+\.\d+\.\d+|changelog)\b/i, score: 92, reason: "A new release is ready" },
  { category: "milestone", pattern: /\b(launch|milestone|public beta|generally available|v1)\b/i, score: 90, reason: "A meaningful product milestone was reached" },
  { category: "feature", pattern: /\b(feat(?:ure)?|add(?:ed|s)?|introduc(?:e|ed)|ship(?:ped)?|support)\b/i, score: 82, reason: "User-facing functionality changed" },
  { category: "performance", pattern: /\b(perf|faster|latency|speed|optimi[sz]|cache)\b/i, score: 80, reason: "The product became meaningfully faster" },
  { category: "bug-fix", pattern: /\b(fix(?:ed)?|bug|resolve[ds]?|regression)\b/i, score: 76, reason: "A meaningful bug was fixed" },
  { category: "docs", pattern: /\b(docs?|readme|documentation)\b/i, score: 42, reason: "Documentation changed" },
  { category: "dependency", pattern: /\b(deps?|dependenc(?:y|ies)|bump|renovate|dependabot)\b/i, score: 20, reason: "This is routine dependency maintenance" },
  { category: "refactor", pattern: /\b(refactor|cleanup|internal|rename)\b/i, score: 32, reason: "This is primarily an internal refactor" },
  { category: "chore", pattern: /\b(chore|format|lint|typo|wip|merge branch)\b/i, score: 12, reason: "This is routine maintenance" },
];

export function heuristicDecision(input: ChangeInput): LlmDecision {
  const text = inputText(input);
  const match = rules.find((rule) => rule.pattern.test(text));
  const category = match?.category ?? "chore";
  let score = match?.score ?? 35;
  if (input.release) score = Math.max(score, 92);
  if (input.commits.length > 4 && category !== "chore") score += 4;
  if (/\b(typo|format|wip|merge)\b/i.test(text)) score = Math.min(score, 18);
  return { score: Math.min(score, 100), category, reason: match?.reason ?? "The change appears mostly internal", angle: category === "feature" ? "progress update" : category.replace("-", " "), sensitive: false };
}

export function heuristicPost(input: ChangeInput, decision: LlmDecision, platform?: string): string {
  const raw = input.release?.name || input.pullRequest?.title || input.title || input.commits[0]?.message || "Made meaningful progress";
  const subject = raw.replace(/^(feat|fix|perf|docs|chore|refactor)(\([^)]*\))?:\s*/i, "").replace(/^(add(?:ed)?|implement(?:ed)?|introduce[ds]?)\s+/i, "").replace(/[.!]+$/, "");
  const change = `${subject.charAt(0).toLowerCase()}${subject.slice(1)}`;
  if (/low[- ]signal|noise|filter(?:ing)? .*commit/i.test(subject)) return platform === "linkedin"
    ? "Most code changes are useful, but not all of them make a useful update.\n\nI added a filtering step that keeps low-signal commits out of the writing queue. Routine maintenance still gets done, but it no longer crowds out the product work and technical decisions people can actually learn from."
    : "Not every code change needs a post. Low-signal commits are now filtered before they reach the writing queue, so routine work does not drown out meaningful progress.";
  if (/approv|review .*post|post .*review/i.test(subject)) return platform === "linkedin"
    ? "Automation is useful right up until it removes the final judgment call.\n\nI added an approval queue for generated posts, including edit and reject actions before anything goes live. The drafting stays automatic; the decision to publish does not."
    : "Generated posts can now be reviewed before they go out. Automation handles the draft, while the final call stays with the builder.";
  if (decision.category === "bug-fix") return `The issue with ${change} is fixed. The affected path now behaves as intended.`;
  if (decision.category === "performance") return `${subject.charAt(0).toUpperCase()}${subject.slice(1)} is now faster, with the unnecessary work removed from the critical path.`;
  if (decision.category === "release") return `${subject.charAt(0).toUpperCase()}${subject.slice(1)} is out now, with the latest work ready to use.`;
  return `${subject.charAt(0).toUpperCase()}${subject.slice(1)} is now in place. The first usable version is ready for real feedback.`;
}
