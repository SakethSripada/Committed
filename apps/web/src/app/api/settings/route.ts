import { loadAutomationSettings, publicSettings, saveAutomationSettings, type AutomationSettings, type PublishingProvider, type ScheduleSettings } from "@committed/automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const providers: PublishingProvider[] = ["x", "linkedin", "bluesky"];
const validTimes = (times: string[]) => times.filter((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
function schedule(input: Partial<ScheduleSettings> | undefined, current: ScheduleSettings): ScheduleSettings {
  const next = { ...current, ...input, intervalMinutes: Math.max(5, Number(input?.intervalMinutes ?? current.intervalMinutes)), times: validTimes(input?.times ?? current.times) };
  new Intl.DateTimeFormat("en", { timeZone: next.timezone }).format();
  return next;
}

export async function GET() {
  return Response.json(publicSettings(loadAutomationSettings()));
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as Partial<AutomationSettings>;
    const current = loadAutomationSettings();
    const destinations = structuredClone(current.destinations);
    for (const provider of providers) {
      const requested = body.destinations?.[provider];
      if (!requested) continue;
      destinations[provider] = {
        enabled: Boolean(requested.enabled),
        timing: requested.timing === "custom" ? "custom" : "shared",
        schedule: schedule(requested.schedule, current.destinations[provider].schedule),
      };
      destinations[provider].schedule.enabled = destinations[provider].enabled && destinations[provider].timing === "custom";
    }
    const next: AutomationSettings = {
      ...current,
      minScore: Math.max(0, Math.min(100, Number(body.minScore ?? current.minScore))),
      tone: String(body.tone ?? current.tone),
      customInstructions: String(body.customInstructions ?? current.customInstructions).slice(0, 2000),
      repositories: Array.isArray(body.repositories) ? body.repositories.map((repo) => ({ fullName: String(repo.fullName), enabled: Boolean(repo.enabled), private: Boolean(repo.private), branch: repo.branch ? String(repo.branch) : undefined })).filter((repo) => /^[^/]+\/[^/]+$/.test(repo.fullName)) : current.repositories,
      schedule: schedule(body.schedule, current.schedule),
      destinations,
      integrations: current.integrations,
    };
    if (next.destinations.x.enabled && !next.integrations.x) return Response.json({ error: "Connect X before enabling X auto-posting." }, { status: 400 });
    if (next.destinations.linkedin.enabled) {
      if (!next.integrations.linkedin) return Response.json({ error: "Connect LinkedIn before enabling LinkedIn auto-posting." }, { status: 400 });
      if (new Date(next.integrations.linkedin.expiresAt).getTime() <= Date.now()) return Response.json({ error: "Reconnect LinkedIn before enabling auto-posting." }, { status: 400 });
    }
    if (next.destinations.bluesky.enabled && (!process.env.BLUESKY_IDENTIFIER || !process.env.BLUESKY_APP_PASSWORD)) return Response.json({ error: "Add the Bluesky keys to .env before enabling Bluesky auto-posting." }, { status: 400 });
    saveAutomationSettings(next);
    return Response.json(publicSettings(next));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save settings." }, { status: 400 });
  }
}
