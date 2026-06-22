import { randomBytes } from "node:crypto";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  if (!clientId || !clientSecret) return Response.redirect(new URL("/?missing=linkedin", request.url));
  const state = randomBytes(24).toString("base64url");
  const callback = new URL("/api/auth/linkedin/callback", request.url).toString();
  const authorize = new URL("https://www.linkedin.com/oauth/v2/authorization");
  authorize.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: callback, state, scope: "openid profile w_member_social" }).toString();
  const response = Response.redirect(authorize);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  response.headers.append("set-cookie", `committed_linkedin_state=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${secure}`);
  return response;
}
