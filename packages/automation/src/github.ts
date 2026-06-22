import type { ChangeInput } from "@committed/core";
import type { GithubRepository } from "./types.js";

const api = "https://api.github.com";

function headers(token?: string): HeadersInit {
  return { accept: "application/vnd.github+json", "x-github-api-version": "2026-03-10", ...(token ? { authorization: `Bearer ${token}` } : {}) };
}

async function github<T>(path: string, token?: string): Promise<T> {
  const response = await fetch(`${api}${path}`, { headers: headers(token) });
  if (!response.ok) throw new Error(`GitHub request failed (${response.status}): ${await response.text()}`);
  return response.json() as Promise<T>;
}

export async function listGithubRepositories(token = process.env.GITHUB_TOKEN): Promise<GithubRepository[]> {
  if (!token) throw new Error("GITHUB_TOKEN is required to list repositories, including private repositories.");
  const results: GithubRepository[] = [];
  for (let page = 1; page <= 10; page++) {
    const repositories = await github<Array<{ full_name: string; private: boolean; default_branch: string; pushed_at: string | null; description: string | null }>>(`/user/repos?per_page=100&page=${page}&sort=pushed&visibility=all&affiliation=owner,collaborator,organization_member`, token);
    results.push(...repositories.map((repo) => ({ fullName: repo.full_name, private: repo.private, defaultBranch: repo.default_branch, pushedAt: repo.pushed_at, description: repo.description })));
    if (repositories.length < 100) break;
  }
  return results;
}

export async function readGithubRepository(fullName: string, since: Date, token = process.env.GITHUB_TOKEN): Promise<ChangeInput> {
  const encoded = fullName.split("/").map(encodeURIComponent).join("/");
  const commits = await github<Array<{ sha: string; commit: { message: string; author: { name: string } | null } }>>(`/repos/${encoded}/commits?per_page=50&since=${encodeURIComponent(since.toISOString())}`, token);
  if (!commits.length) throw new Error(`No commits found for ${fullName} in the selected window.`);
  const details = await Promise.all(commits.slice(0, 10).map((commit) => github<{ files?: Array<{ filename: string; status: string; additions: number; deletions: number; patch?: string }> }>(`/repos/${encoded}/commits/${commit.sha}`, token)));
  const diff = details.flatMap((detail) => detail.files ?? []).map((file) => `${file.status} ${file.filename} (+${file.additions} -${file.deletions})\n${file.patch ?? ""}`).join("\n").slice(0, 18_000);
  return { repository: fullName, event: "scheduled", commits: commits.map((commit) => ({ sha: commit.sha, message: commit.commit.message, author: commit.commit.author?.name })), diff };
}
