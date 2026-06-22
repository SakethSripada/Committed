import { loadAutomationSettings, saveAutomationSettings } from "@committed/automation";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const expectedState = cookieStore.get("committed_x_state")?.value;
  const verifier = cookieStore.get("committed_x_verifier")?.value;
  if (!code || !state || state !== expectedState || !verifier) return Response.json({ error: "Invalid or expired X authorization." }, { status: 400 });
  const clientId = process.env.X_CLIENT_ID;
  if (!clientId) return Response.json({ error: "X_CLIENT_ID is not configured." }, { status: 500 });
  const callback = new URL("/api/auth/x/callback", request.url).toString();
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (process.env.X_CLIENT_SECRET) headers.authorization = `Basic ${Buffer.from(`${clientId}:${process.env.X_CLIENT_SECRET}`).toString("base64")}`;
  const body = new URLSearchParams({ code, grant_type: "authorization_code", client_id: clientId, redirect_uri: callback, code_verifier: verifier });
  const tokenResponse = await fetch("https://api.x.com/2/oauth2/token", { method: "POST", headers, body });
  if (!tokenResponse.ok) return Response.json({ error: `X token exchange failed (${tokenResponse.status}).` }, { status: 502 });
  const token = await tokenResponse.json() as { access_token: string; refresh_token?: string; expires_in?: number };
  const meResponse = await fetch("https://api.x.com/2/users/me", { headers: { authorization: `Bearer ${token.access_token}` } });
  const me = meResponse.ok ? await meResponse.json() as { data?: { username?: string } } : {};
  const settings = loadAutomationSettings();
  settings.integrations.x = { accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : undefined, username: me.data?.username };
  saveAutomationSettings(settings);
  cookieStore.delete("committed_x_state"); cookieStore.delete("committed_x_verifier");
  return Response.redirect(new URL("/?connected=x", request.url));
}
