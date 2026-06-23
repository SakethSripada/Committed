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

export interface LinkedInTokens {
  accessToken: string;
  memberId: string;
  expiresAt: string;
  name?: string;
}

export type PublishingProvider = "x" | "linkedin" | "bluesky";

export interface DestinationSettings {
  enabled: boolean;
  timing: "shared" | "custom";
  schedule: ScheduleSettings;
}

export interface AutomationSettings {
  version: 2;
  minScore: number;
  tone: string;
  customInstructions: string;
  repositories: ManagedRepository[];
  schedule: ScheduleSettings;
  destinations: Record<PublishingProvider, DestinationSettings>;
  integrations: { x?: XTokens; linkedin?: LinkedInTokens };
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
  publications?: Array<{ provider: PublishingProvider; published: boolean; url?: string; error?: string }>;
}
