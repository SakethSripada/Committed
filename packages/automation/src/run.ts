import { LinkedInAdapter, XAdapter, createAdapter } from "@committed/adapters";
import { analyzeChanges } from "@committed/core";
import { closeSync, mkdirSync, openSync, unlinkSync } from "node:fs";
import { dirname } from "node:path";
import { readGithubRepository } from "./github.js";
import { loadAutomationSettings, saveAutomationSettings, settingsPath } from "./store.js";
import { markScheduleRun, scheduleIsDue } from "./schedule.js";
import type { AutomationRun, AutomationSettings } from "./types.js";

export async function runRepository(fullName: string, settings = loadAutomationSettings()): Promise<AutomationRun> {
  const since = settings.schedule.lastRunAt ? new Date(settings.schedule.lastRunAt) : new Date(Date.now() - 24 * 60 * 60_000);
  const input = await readGithubRepository(fullName, since, process.env.GITHUB_TOKEN);
  input.recentPosts = settings.recentPosts;
  const decision = await analyzeChanges(input, { minScore: settings.minScore, tone: settings.tone, customInstructions: settings.customInstructions, platform: settings.provider, apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL });
  let published = false;
  let url: string | undefined;
  if (decision.shouldPost && decision.post) {
    if (settings.autoPost && settings.provider === "x") {
      const tokens = settings.integrations.x;
      if (!tokens) throw new Error("Connect X before enabling X auto-posting.");
      const adapter = new XAdapter({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        clientId: process.env.X_CLIENT_ID,
        clientSecret: process.env.X_CLIENT_SECRET,
        onRefresh: async (fresh) => { settings.integrations.x = { ...tokens, ...fresh }; saveAutomationSettings(settings); },
      });
      const result = await adapter.publish(decision.post);
      published = result.published; url = result.url;
    } else if (settings.autoPost && settings.provider === "linkedin") {
      const tokens = settings.integrations.linkedin;
      if (!tokens) throw new Error("Connect LinkedIn before enabling LinkedIn auto-posting.");
      if (new Date(tokens.expiresAt).getTime() <= Date.now()) throw new Error("LinkedIn authorization expired. Reconnect LinkedIn in the dashboard to resume auto-posting.");
      const result = await new LinkedInAdapter({ accessToken: tokens.accessToken, memberId: tokens.memberId }).publish(decision.post);
      published = result.published; url = result.url;
    } else if (settings.autoPost) {
      const result = await createAdapter(settings.provider).publish(decision.post);
      published = result.published; url = result.url;
    }
    if (published) settings.recentPosts = [decision.post, ...settings.recentPosts].slice(0, 50);
  }
  saveAutomationSettings(settings);
  return { repository: fullName, shouldPost: decision.shouldPost, score: decision.score, post: decision.post, published, url };
}

export async function runAll(settings = loadAutomationSettings()): Promise<AutomationRun[]> {
  const repositories = settings.repositories.filter((repository) => repository.enabled);
  const results: AutomationRun[] = [];
  for (const repository of repositories) {
    try { results.push(await runRepository(repository.fullName, settings)); }
    catch (error) { results.push({ repository: repository.fullName, shouldPost: false, score: 0, post: error instanceof Error ? error.message : "Run failed", published: false }); }
  }
  return results;
}

export async function runDue(settings = loadAutomationSettings(), force = false): Promise<AutomationRun[]> {
  if (!force && !scheduleIsDue(settings.schedule)) return [];
  const lock = `${settingsPath()}.lock`;
  mkdirSync(dirname(lock), { recursive: true, mode: 0o700 });
  let descriptor: number;
  try { descriptor = openSync(lock, "wx", 0o600); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") return []; throw error; }
  try {
    settings.schedule = markScheduleRun(settings.schedule);
    saveAutomationSettings(settings);
    return await runAll(settings);
  } finally {
    closeSync(descriptor);
    unlinkSync(lock);
  }
}
