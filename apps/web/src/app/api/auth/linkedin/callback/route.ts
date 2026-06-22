import { loadAutomationSettings, saveAutomationSettings } from "@committed/automation";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const cookieStore = await cookies();
  const expectedState = cookieStore.get("committed_linkedin_state")?.value;
  if (error) return Response.redirect(new URL(`/?linkedin_error=${encodeURIComponent(error)}`, request.url));
  if (!code || !state || state !== expectedState) return Response.redirect(new URL("/?linkedin_error=invalid_state", request.url));
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  if (!clientId || !clientSecret) return Response.redirect(new URL("/?missing=linkedin", request.url));
  const callback = new URL("/api/auth/linkedin/callback", request.url).toString();
  const tokenResponse = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, client_secret: clientSecret, redirect_uri: callback }),
  });
  if (!tokenResponse.ok) return Response.redirect(new URL(`/?linkedin_error=token_${tokenResponse.status}`, request.url));
  const token = await tokenResponse.json() as { access_token: string; expires_in: number };
  const profileResponse = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { authorization: `Bearer ${token.access_token}` } });
  if (!profileResponse.ok) return Response.redirect(new URL(`/?linkedin_error=profile_${profileResponse.status}`, request.url));
  const profile = await profileResponse.json() as { sub: string; name?: string };
  const settings = loadAutomationSettings();
  settings.integrations.linkedin = {
    accessToken: token.access_token,
    memberId: profile.sub,
    expiresAt: new Date(Date.now() + token.expires_in * 1000).toISOString(),
    name: profile.name,
  };
  saveAutomationSettings(settings);
  cookieStore.delete("committed_linkedin_state");
  return Response.redirect(new URL("/?connected=linkedin", request.url));
}
