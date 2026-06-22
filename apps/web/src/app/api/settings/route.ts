import { loadAutomationSettings, publicSettings, saveAutomationSettings, type AutomationSettings } from "@committed/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(publicSettings(loadAutomationSettings()));
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as Partial<AutomationSettings>;
    const current = loadAutomationSettings();
    const next: AutomationSettings = {
      ...current,
      autoPost: Boolean(body.autoPost),
      provider: ["dry-run", "x", "linkedin", "bluesky"].includes(body.provider ?? "") ? body.provider! : current.provider,
      minScore: Math.max(0, Math.min(100, Number(body.minScore ?? current.minScore))),
      tone: String(body.tone ?? current.tone),
      customInstructions: String(body.customInstructions ?? current.customInstructions).slice(0, 2000),
      repositories: Array.isArray(body.repositories) ? body.repositories.map((repo) => ({ fullName: String(repo.fullName), enabled: Boolean(repo.enabled), private: Boolean(repo.private), branch: repo.branch ? String(repo.branch) : undefined })).filter((repo) => /^[^/]+\/[^/]+$/.test(repo.fullName)) : current.repositories,
      schedule: {
        ...current.schedule,
        ...(body.schedule ?? {}),
        intervalMinutes: Math.max(5, Number(body.schedule?.intervalMinutes ?? current.schedule.intervalMinutes)),
        times: (body.schedule?.times ?? current.schedule.times).filter((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)),
      },
      integrations: current.integrations,
    };
    new Intl.DateTimeFormat("en", { timeZone: next.schedule.timezone }).format();
    if (next.autoPost && next.provider === "x" && !next.integrations.x) return Response.json({ error: "Connect X before enabling X auto-posting." }, { status: 400 });
    if (next.autoPost && next.provider === "linkedin") {
      if (!next.integrations.linkedin) return Response.json({ error: "Connect LinkedIn before enabling LinkedIn auto-posting." }, { status: 400 });
      if (new Date(next.integrations.linkedin.expiresAt).getTime() <= Date.now()) return Response.json({ error: "Reconnect LinkedIn before enabling auto-posting." }, { status: 400 });
    }
    saveAutomationSettings(next);
    return Response.json(publicSettings(next));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save settings." }, { status: 400 });
  }
}
