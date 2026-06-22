import { listGithubRepositories, loadAutomationSettings } from "@committed/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = loadAutomationSettings();
    return Response.json(await listGithubRepositories(settings.integrations.github?.token ?? process.env.GITHUB_TOKEN));
  }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Could not load repositories." }, { status: 500 }); }
}
