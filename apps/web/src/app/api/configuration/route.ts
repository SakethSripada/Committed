export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return Response.json({
    openai: { configured: Boolean(process.env.OPENAI_API_KEY) },
    github: { configured: Boolean(process.env.GITHUB_TOKEN) },
    x: { configured: Boolean(process.env.X_CLIENT_ID), callbackUrl: new URL("/api/auth/x/callback", request.url).toString() },
    bluesky: { configured: Boolean(process.env.BLUESKY_IDENTIFIER && process.env.BLUESKY_APP_PASSWORD) },
  });
}
