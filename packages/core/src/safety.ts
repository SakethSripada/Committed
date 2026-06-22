import type { ChangeInput } from "./types.js";

const secretPatterns = [
  /(?:api|access|secret)[_-]?key\s*[:=]\s*["']?[A-Za-z0-9_\-]{16,}/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /gh[oprsu]_[A-Za-z0-9]{30,}/,
  /sk-[A-Za-z0-9_-]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /(?:password|passwd)\s*[:=]\s*[^\s]{8,}/i,
];

export function inputText(input: ChangeInput): string {
  return [
    input.title,
    ...input.commits.map((commit) => commit.message),
    input.pullRequest?.title,
    input.pullRequest?.body,
    input.release?.name,
    input.release?.body,
    input.diff,
  ].filter(Boolean).join("\n");
}

export function findSafetyWarnings(input: ChangeInput): string[] {
  const text = inputText(input);
  const warnings: string[] = [];
  if (secretPatterns.some((pattern) => pattern.test(text))) warnings.push("Possible secret detected; analysis was blocked before any LLM call.");
  if (/\b(?:cve|zero[- ]day|auth bypass|privilege escalation|vulnerability|exploit)\b/i.test(text)) warnings.push("Security-sensitive work detected; automatic posting is disabled.");
  return warnings;
}

function words(value: string): Set<string> {
  return new Set(value.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((word) => word.length > 3));
}

export function isDuplicate(candidate: string, history: string[]): boolean {
  const a = words(candidate);
  if (!a.size) return false;
  return history.some((post) => {
    const b = words(post);
    const overlap = [...a].filter((word) => b.has(word)).length;
    return overlap / Math.max(a.size, b.size, 1) > 0.62;
  });
}
