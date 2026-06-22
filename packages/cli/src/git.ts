import { execFileSync } from "node:child_process";
import type { ChangeInput } from "@committed/core";

function git(args: string[], cwd: string): string {
  try { return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); }
  catch (error) { throw new Error(`Could not read git history. Run Committed inside a Git repository. ${error instanceof Error ? error.message : ""}`); }
}

export function readRepository(cwd = process.cwd(), mode: "commit" | "daily-summary" = "daily-summary"): ChangeInput {
  git(["rev-parse", "--is-inside-work-tree"], cwd);
  let repository = cwd.split("/").pop();
  try { repository = git(["remote", "get-url", "origin"], cwd).replace(/^.*github\.com[/:]/, "").replace(/\.git$/, "") || repository; }
  catch { /* Local repositories do not need a remote. */ }
  const range = mode === "commit" ? "-1" : "--since=24 hours ago";
  const log = git(["log", range, "--pretty=format:%H%x1f%an%x1f%s%x1e"], cwd);
  const commits = log.split("\x1e").filter(Boolean).map((entry) => { const [sha, author, message] = entry.trim().split("\x1f"); return { sha, author, message }; });
  if (!commits.length) throw new Error("No commits found in the selected window.");
  const oldest = commits.at(-1)?.sha;
  const newest = commits[0]?.sha;
  let diff = "";
  if (oldest && newest) {
    try { diff = git(["diff", `${oldest}^`, newest, "--stat", "--", ":(exclude)package-lock.json", ":(exclude)*.lock"], cwd); }
    catch { diff = git(["show", "--stat", "--format=", newest], cwd); }
  }
  return { repository, event: process.env.GITHUB_EVENT_NAME ?? "local", commits, diff: diff.slice(0, 12_000) };
}
