import { analyzeChanges, type ChangeInput } from "@committed/core";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { repository?: string; summary?: string; minScore?: number; tone?: string; customInstructions?: string; platform?: string };
    if (!body.summary?.trim()) return Response.json({ error: "Tell Committed what changed." }, { status: 400 });
    const input: ChangeInput = {
      repository: body.repository?.trim() || "your/repository",
      event: "dashboard-preview",
      title: body.summary.trim(),
      commits: [{ message: body.summary.trim() }],
    };
    const decision = await analyzeChanges(input, {
      minScore: Math.max(0, Math.min(100, body.minScore ?? 75)),
      tone: body.tone ?? "casual-builder",
      customInstructions: body.customInstructions,
      platform: body.platform,
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL,
    });
    return Response.json(decision);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Analysis failed." }, { status: 500 });
  }
}
