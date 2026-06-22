export type Category =
  | "feature" | "bug-fix" | "performance" | "refactor" | "release"
  | "milestone" | "chore" | "docs" | "dependency" | "security-sensitive";

export interface ChangeInput {
  repository?: string;
  event?: string;
  title?: string;
  commits: Array<{ sha?: string; message: string; author?: string }>;
  pullRequest?: { title: string; body?: string; merged?: boolean };
  release?: { tag: string; name?: string; body?: string };
  diff?: string;
  recentPosts?: string[];
}

export interface Decision {
  shouldPost: boolean;
  score: number;
  category: Category;
  reason: string;
  angle: string;
  post: string | null;
  engine: "openai" | "heuristic";
  warnings: string[];
}

export interface AnalysisOptions {
  minScore?: number;
  tone?: string;
  customInstructions?: string;
  platform?: string;
  apiKey?: string;
  model?: string;
}

export interface LlmDecision {
  score: number;
  category: Category;
  reason: string;
  angle: string;
  sensitive: boolean;
}

export interface LlmProvider {
  decide(input: ChangeInput): Promise<LlmDecision>;
  generate(input: ChangeInput, decision: LlmDecision, tone: string, customInstructions?: string, platform?: string): Promise<string>;
}
