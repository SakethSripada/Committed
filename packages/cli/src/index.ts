#!/usr/bin/env node
import "dotenv/config";
import { Command } from "commander";
import {
  listGithubRepositories,
  loadAutomationSettings,
  runAll,
  runDue,
  runRepository,
  saveAutomationSettings,
  settingsPath,
} from "@committed/automation";
import { initConfig } from "./config.js";
import { printResult, runCommitted } from "./run.js";
import { connectX } from "./x-oauth.js";
import { connectLinkedIn } from "./linkedin-oauth.js";

const program = new Command().name("committed").description("Turn meaningful Git progress into build-in-public updates").version("0.1.0");

async function execute(overrides = {}) { printResult(await runCommitted(overrides)); }
program.command("analyze").description("Analyze recent work without publishing").action(() => execute({ autoPost: false }));
program.command("dry-run").description("Analyze and preview a post").action(() => execute({ autoPost: false }));
program.command("post").description("Publish only when autoPost is enabled in config").action(() => execute());
program.command("init").description("Create a safe starter config").action(() => console.log(`Created ${initConfig()}`));

const repos = program.command("repo").description("Manage repositories used by scheduled automation");
repos.command("list").option("--available", "List repositories available from GitHub").action(async ({ available }) => {
  if (available) {
    const discovered = await listGithubRepositories(process.env.GITHUB_TOKEN);
    discovered.forEach((repo) => console.log(`${repo.private ? "private" : "public "}  ${repo.fullName}`));
    return;
  }
  const settings = loadAutomationSettings();
  if (!settings.repositories.length) console.log("No repositories selected. Use: committed repo add owner/repo");
  settings.repositories.forEach((repo) => console.log(`${repo.enabled ? "enabled " : "disabled"}  ${repo.private ? "private" : "public "}  ${repo.fullName}`));
});
repos.command("add <repository>").option("--private", "Mark as private").action((repository, options) => {
  const settings = loadAutomationSettings();
  const existing = settings.repositories.find((repo) => repo.fullName === repository);
  if (existing) { existing.enabled = true; existing.private = Boolean(options.private || existing.private); }
  else settings.repositories.push({ fullName: repository, private: Boolean(options.private), enabled: true });
  saveAutomationSettings(settings); console.log(`Added ${repository}`);
});
repos.command("remove <repository>").action((repository) => {
  const settings = loadAutomationSettings();
  settings.repositories = settings.repositories.filter((repo) => repo.fullName !== repository);
  saveAutomationSettings(settings); console.log(`Removed ${repository}`);
});
repos.command("enable <repository>").action((repository) => {
  const settings = loadAutomationSettings(); const repo = settings.repositories.find((item) => item.fullName === repository);
  if (!repo) throw new Error(`Repository not configured: ${repository}`); repo.enabled = true; saveAutomationSettings(settings);
});
repos.command("disable <repository>").action((repository) => {
  const settings = loadAutomationSettings(); const repo = settings.repositories.find((item) => item.fullName === repository);
  if (!repo) throw new Error(`Repository not configured: ${repository}`); repo.enabled = false; saveAutomationSettings(settings);
});

const schedule = program.command("schedule").description("Configure automatic run times");
schedule.command("show").action(() => console.log(JSON.stringify(loadAutomationSettings().schedule, null, 2)));
schedule.command("every <minutes>").action((minutes) => {
  const value = Number(minutes); if (!Number.isFinite(value) || value < 5) throw new Error("Interval must be at least 5 minutes.");
  const settings = loadAutomationSettings(); settings.schedule = { ...settings.schedule, enabled: true, kind: "interval", intervalMinutes: value }; saveAutomationSettings(settings); console.log(`Scheduled every ${value} minutes.`);
});
schedule.command("at <times...>").option("--timezone <timezone>", "IANA timezone", "UTC").action((times, options) => {
  if (!times.every((time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) throw new Error("Times must use 24-hour HH:MM format.");
  new Intl.DateTimeFormat("en", { timeZone: options.timezone }).format();
  const settings = loadAutomationSettings(); settings.schedule = { ...settings.schedule, enabled: true, kind: "times", times, timezone: options.timezone }; saveAutomationSettings(settings); console.log(`Scheduled at ${times.join(", ")} (${options.timezone}).`);
});
schedule.command("on").action(() => { const settings = loadAutomationSettings(); settings.schedule.enabled = true; saveAutomationSettings(settings); console.log("Schedule enabled."); });
schedule.command("off").action(() => { const settings = loadAutomationSettings(); settings.schedule.enabled = false; saveAutomationSettings(settings); console.log("Schedule disabled."); });

program.command("auto-post <state>").option("--provider <provider>", "x, linkedin, bluesky, or dry-run", "x").action((state, options) => {
  if (!["on", "off"].includes(state)) throw new Error("Use auto-post on or auto-post off.");
  if (!["x", "linkedin", "bluesky", "dry-run"].includes(options.provider)) throw new Error("Provider must be x, linkedin, bluesky, or dry-run.");
  const settings = loadAutomationSettings(); settings.autoPost = state === "on"; settings.provider = options.provider; saveAutomationSettings(settings);
  console.log(`Auto-post ${settings.autoPost ? "enabled" : "disabled"}; provider ${settings.provider}.`);
});
program.command("instructions [text]").description("Set or view custom post-writing instructions").action((text) => {
  const settings = loadAutomationSettings();
  if (typeof text === "string") { settings.customInstructions = text; saveAutomationSettings(settings); console.log("Custom instructions saved."); }
  else console.log(settings.customInstructions || "No custom instructions configured.");
});

const x = program.command("x").description("Manage the X integration");
x.command("connect").description("Connect X with OAuth 2.0 PKCE").action(async () => { await connectX(); console.log("X connected."); });
x.command("connect-token").description("Save X OAuth user tokens from environment variables").action(() => {
  if (!process.env.X_USER_ACCESS_TOKEN) throw new Error("Set X_USER_ACCESS_TOKEN first.");
  const settings = loadAutomationSettings(); settings.integrations.x = { accessToken: process.env.X_USER_ACCESS_TOKEN, refreshToken: process.env.X_REFRESH_TOKEN }; saveAutomationSettings(settings); console.log("X user token saved securely.");
});
x.command("status").action(() => console.log(loadAutomationSettings().integrations.x ? "X is connected." : "X is not connected."));
x.command("disconnect").action(() => { const settings = loadAutomationSettings(); delete settings.integrations.x; settings.autoPost = false; saveAutomationSettings(settings); console.log("X disconnected and auto-post disabled."); });

const linkedin = program.command("linkedin").description("Manage the LinkedIn integration");
linkedin.command("connect").description("Connect LinkedIn in your browser").action(async () => { await connectLinkedIn(); console.log("LinkedIn connected."); });
linkedin.command("connect-token").description("Save a LinkedIn user token from environment variables").action(() => {
  if (!process.env.LINKEDIN_ACCESS_TOKEN || !process.env.LINKEDIN_MEMBER_ID) throw new Error("Set LINKEDIN_ACCESS_TOKEN and LINKEDIN_MEMBER_ID first.");
  const settings = loadAutomationSettings();
  settings.integrations.linkedin = { accessToken: process.env.LINKEDIN_ACCESS_TOKEN, memberId: process.env.LINKEDIN_MEMBER_ID, expiresAt: process.env.LINKEDIN_EXPIRES_AT || new Date(Date.now() + 60 * 86_400_000).toISOString() };
  saveAutomationSettings(settings); console.log("LinkedIn token saved securely.");
});
linkedin.command("status").action(() => {
  const integration = loadAutomationSettings().integrations.linkedin;
  if (!integration) { console.log("LinkedIn is not connected."); return; }
  const remaining = Math.ceil((new Date(integration.expiresAt).getTime() - Date.now()) / 86_400_000);
  console.log(remaining <= 0 ? "LinkedIn authorization has expired. Reconnect before publishing." : `LinkedIn is connected. Authorization expires in ${remaining} days.`);
});
linkedin.command("disconnect").action(() => { const settings = loadAutomationSettings(); delete settings.integrations.linkedin; if (settings.provider === "linkedin") settings.autoPost = false; saveAutomationSettings(settings); console.log("LinkedIn disconnected."); });

program.command("run [repository]").description("Run configured remote repositories now").action(async (repository) => {
  const results = repository ? [await runRepository(repository)] : await runAll(); console.log(JSON.stringify(results, null, 2));
});
program.command("worker").option("--poll <seconds>", "Schedule polling interval", "60").description("Keep scheduled automation running").action(async ({ poll }) => {
  const seconds = Math.max(10, Number(poll)); console.log(`Worker running. Config: ${settingsPath()}`);
  while (true) {
    try { const results = await runDue(); if (results.length) console.log(JSON.stringify(results, null, 2)); }
    catch (error) { console.error(`Worker run failed: ${error instanceof Error ? error.message : error}`); }
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
});
program.action(() => execute({ autoPost: false }));
program.parseAsync().catch((error) => { console.error(`Committed: ${error instanceof Error ? error.message : error}`); process.exitCode = 1; });
