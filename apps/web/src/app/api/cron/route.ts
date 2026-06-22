import { runDue } from "@committed/automation";

export const runtime = "nodejs";

async function handle(request: Request) {
  const secret = process.env.COMMITTED_CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(await runDue());
}

export const GET = handle;
export const POST = handle;
