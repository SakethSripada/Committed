import { listGithubRepositories, loadAutomationSettings, saveAutomationSettings } from "@committed/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { token } = await request.json() as { token?: string };
    if (!token?.trim()) return Response.json({ error: "Enter a GitHub personal access token." }, { status: 400 });
    const repositories = await listGithubRepositories(token.trim());
    const userResponse = await fetch("https://api.github.com/user", { headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token.trim()}`, "x-github-api-version": "2026-03-10" } });
    const user = userResponse.ok ? await userResponse.json() as { login?: string } : {};
    const settings = loadAutomationSettings();
    settings.integrations.github = { token: token.trim(), username: user.login };
    saveAutomationSettings(settings);
    return Response.json({ connected: true, username: user.login, repositories });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "GitHub connection failed." }, { status: 400 });
  }
}

export async function DELETE() {
  const settings = loadAutomationSettings();
  delete settings.integrations.github;
  settings.repositories = [];
  saveAutomationSettings(settings);
  return Response.json({ connected: false });
}
