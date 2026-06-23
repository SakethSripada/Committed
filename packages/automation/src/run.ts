import { LinkedInAdapter, XAdapter, createAdapter } from "@committed/adapters";
import { analyzeChanges } from "@committed/core";
import { closeSync, mkdirSync, openSync, unlinkSync } from "node:fs";
import { dirname } from "node:path";
import { readGithubRepository } from "./github.js";
import { loadAutomationSettings, saveAutomationSettings, settingsPath } from "./store.js";
import { markScheduleRun, scheduleIsDue } from "./schedule.js";
import type { AutomationRun, AutomationSettings, PublishingProvider } from "./types.js";

const publishingProviders = (settings: AutomationSettings): PublishingProvider[] =>
  (Object.keys(settings.destinations) as PublishingProvider[]).filter((provider) => settings.destinations[provider].enabled);

async function publish(provider: PublishingProvider, post: string, settings: AutomationSettings): Promise<{ published: boolean; url?: string }> {
  if (provider === "x") {
    const tokens = settings.integrations.x;
    if (!tokens) throw new Error("Connect X before enabling X auto-posting.");
    return new XAdapter({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      clientId: process.env.X_CLIENT_ID,
      clientSecret: process.env.X_CLIENT_SECRET,
      onRefresh: async (fresh) => { settings.integrations.x = { ...tokens, ...fresh }; saveAutomationSettings(settings); },
    }).publish(post);
  }
  if (provider === "linkedin") {
    const tokens = settings.integrations.linkedin;
    if (!tokens) throw new Error("Connect LinkedIn before enabling LinkedIn auto-posting.");
    if (new Date(tokens.expiresAt).getTime() <= Date.now()) throw new Error("LinkedIn authorization expired. Reconnect LinkedIn in the dashboard to resume auto-posting.");
    return new LinkedInAdapter({ accessToken: tokens.accessToken, memberId: tokens.memberId }).publish(post);
  }
  return createAdapter("bluesky").publish(post);
}

export async function runRepository(fullName: string, settings = loadAutomationSettings(), providers = publishingProviders(settings), since = new Date(Date.now() - 24 * 60 * 60_000)): Promise<AutomationRun> {
  const input = await readGithubRepository(fullName, since, process.env.GITHUB_TOKEN);
  const recentPosts = [...settings.recentPosts];
  input.recentPosts = recentPosts;

  if (!providers.length) {
    const decision = await analyzeChanges(input, { minScore: settings.minScore, tone: settings.tone, customInstructions: settings.customInstructions, apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL });
    return { repository: fullName, shouldPost: decision.shouldPost, score: decision.score, post: decision.post, published: false, publications: [] };
  }

  const publications: NonNullable<AutomationRun["publications"]> = [];
  let firstPost: string | null = null;
  let highestScore = 0;
  let shouldPost = false;
  for (const provider of providers) {
    const decision = await analyzeChanges({ ...input, recentPosts }, { minScore: settings.minScore, tone: settings.tone, customInstructions: settings.customInstructions, platform: provider, apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL });
    highestScore = Math.max(highestScore, decision.score);
    shouldPost ||= decision.shouldPost;
    if (!firstPost && decision.post) firstPost = decision.post;
    if (!decision.shouldPost || !decision.post) {
      publications.push({ provider, published: false });
      continue;
    }
    try {
      const result = await publish(provider, decision.post, settings);
      publications.push({ provider, published: result.published, url: result.url });
      if (result.published) settings.recentPosts = [decision.post, ...settings.recentPosts].slice(0, 50);
    } catch (error) {
      publications.push({ provider, published: false, error: error instanceof Error ? error.message : "Publishing failed" });
    }
  }
  saveAutomationSettings(settings);
  const successful = publications.find((result) => result.published);
  return { repository: fullName, shouldPost, score: highestScore, post: firstPost, published: Boolean(successful), url: successful?.url, publications };
}

export async function runAll(settings = loadAutomationSettings(), providers = publishingProviders(settings), since?: Date): Promise<AutomationRun[]> {
  const repositories = settings.repositories.filter((repository) => repository.enabled);
  const results: AutomationRun[] = [];
  for (const repository of repositories) {
    try { results.push(await runRepository(repository.fullName, settings, providers, since)); }
    catch (error) { results.push({ repository: repository.fullName, shouldPost: false, score: 0, post: error instanceof Error ? error.message : "Run failed", published: false, publications: [] }); }
  }
  return results;
}

export async function runDue(settings = loadAutomationSettings(), force = false): Promise<AutomationRun[]> {
  const sharedProviders = publishingProviders(settings).filter((provider) => settings.destinations[provider].timing === "shared");
  const sharedDue = sharedProviders.length > 0 && (force || scheduleIsDue(settings.schedule));
  const groups: Array<{ providers: PublishingProvider[]; since: Date }> = [];
  if (sharedDue) groups.push({ providers: sharedProviders, since: settings.schedule.lastRunAt ? new Date(settings.schedule.lastRunAt) : new Date(Date.now() - 86_400_000) });
  for (const provider of publishingProviders(settings).filter((candidate) => settings.destinations[candidate].timing === "custom")) {
    const schedule = settings.destinations[provider].schedule;
    if (force || scheduleIsDue(schedule)) groups.push({ providers: [provider], since: schedule.lastRunAt ? new Date(schedule.lastRunAt) : new Date(Date.now() - 86_400_000) });
  }
  if (!groups.length) return [];

  const lock = `${settingsPath()}.lock`;
  mkdirSync(dirname(lock), { recursive: true, mode: 0o700 });
  let descriptor: number;
  try { descriptor = openSync(lock, "wx", 0o600); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") return []; throw error; }
  try {
    if (sharedDue) settings.schedule = markScheduleRun(settings.schedule);
    for (const group of groups.filter((group) => group.providers.length === 1)) {
      const provider = group.providers[0];
      if (settings.destinations[provider].timing === "custom") settings.destinations[provider].schedule = markScheduleRun(settings.destinations[provider].schedule);
    }
    saveAutomationSettings(settings);
    const results: AutomationRun[] = [];
    for (const group of groups) results.push(...await runAll(settings, group.providers, group.since));
    return results;
  } finally {
    closeSync(descriptor);
    unlinkSync(lock);
  }
}
