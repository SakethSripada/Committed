export interface ManagedRepository {
  fullName: string;
  enabled: boolean;
  private: boolean;
  branch?: string;
}

export interface ScheduleSettings {
  enabled: boolean;
  kind: "interval" | "times";
  intervalMinutes: number;
  times: string[];
  timezone: string;
  lastRunAt?: string;
  lastTimeKey?: string;
}

export interface XTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  username?: string;
}

export interface AutomationSettings {
  version: 1;
  autoPost: boolean;
  provider: "dry-run" | "x" | "bluesky";
  minScore: number;
  tone: string;
  repositories: ManagedRepository[];
  schedule: ScheduleSettings;
  integrations: { x?: XTokens; github?: { token: string; username?: string } };
  recentPosts: string[];
}

export interface GithubRepository {
  fullName: string;
  private: boolean;
  defaultBranch: string;
  pushedAt: string | null;
  description: string | null;
}

export interface AutomationRun {
  repository: string;
  shouldPost: boolean;
  score: number;
  post: string | null;
  published: boolean;
  url?: string;
}
