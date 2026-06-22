import { runAll, runRepository } from "@committed/automation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as { repository?: string };
    const results = body.repository ? [await runRepository(body.repository)] : await runAll();
    return Response.json(results);
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Automation failed." }, { status: 500 }); }
}
