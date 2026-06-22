import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { AutomationSettings } from "./types.js";

export const defaultSettings: AutomationSettings = {
  version: 1,
  autoPost: false,
  provider: "dry-run",
  minScore: 75,
  tone: "casual-builder",
  customInstructions: "",
  repositories: [],
  schedule: { enabled: false, kind: "interval", intervalMinutes: 1440, times: ["18:00"], timezone: "UTC" },
  integrations: {},
  recentPosts: [],
};

export function settingsPath(env: NodeJS.ProcessEnv = process.env): string {
  if (env.COMMITTED_CONFIG_PATH) return resolve(/* turbopackIgnore: true */ env.COMMITTED_CONFIG_PATH);
  return join(/* turbopackIgnore: true */ process.cwd(), ".committed", "automation.json");
}

export function loadAutomationSettings(env: NodeJS.ProcessEnv = process.env): AutomationSettings {
  const path = settingsPath(env);
  if (!existsSync(path)) return structuredClone(defaultSettings);
  const saved = JSON.parse(readFileSync(path, "utf8")) as Partial<AutomationSettings>;
  const next: AutomationSettings = {
    ...structuredClone(defaultSettings),
    ...saved,
    schedule: { ...defaultSettings.schedule, ...saved.schedule },
    integrations: { ...defaultSettings.integrations, ...saved.integrations },
    repositories: saved.repositories ?? [],
    recentPosts: saved.recentPosts ?? [],
  };
  const legacy = next.integrations as AutomationSettings["integrations"] & { github?: unknown };
  if (legacy.github) { delete legacy.github; saveAutomationSettings(next, env); }
  return next;
}

export function saveAutomationSettings(settings: AutomationSettings, env: NodeJS.ProcessEnv = process.env): void {
  const path = settingsPath(env);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 });
  chmodSync(temporary, 0o600);
  renameSync(temporary, path);
}

export function updateAutomationSettings(update: Partial<AutomationSettings>, env: NodeJS.ProcessEnv = process.env): AutomationSettings {
  const current = loadAutomationSettings(env);
  const next = { ...current, ...update, schedule: { ...current.schedule, ...update.schedule }, integrations: { ...current.integrations, ...update.integrations } };
  saveAutomationSettings(next, env);
  return next;
}

export function publicSettings(settings: AutomationSettings) {
  const linkedin = settings.integrations.linkedin;
  const linkedinDaysRemaining = linkedin ? Math.ceil((new Date(linkedin.expiresAt).getTime() - Date.now()) / 86_400_000) : undefined;
  return {
    ...settings,
    integrations: {
      x: settings.integrations.x ? { connected: true, username: settings.integrations.x.username } : { connected: false },
      linkedin: linkedin ? {
        connected: true,
        name: linkedin.name,
        expiresAt: linkedin.expiresAt,
        daysRemaining: linkedinDaysRemaining,
        status: linkedinDaysRemaining! <= 0 ? "expired" : linkedinDaysRemaining! <= 7 ? "expiring" : "connected",
      } : { connected: false },
    },
  };
}
