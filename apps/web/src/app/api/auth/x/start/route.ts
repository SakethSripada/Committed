import { createHash, randomBytes } from "node:crypto";

export const runtime = "nodejs";

function base64url(value: Buffer): string { return value.toString("base64url"); }

export async function GET(request: Request) {
  const clientId = process.env.X_CLIENT_ID;
  if (!clientId) return Response.json({ error: "X_CLIENT_ID is not configured." }, { status: 500 });
  const verifier = base64url(randomBytes(48));
  const state = base64url(randomBytes(24));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  const callback = new URL("/api/auth/x/callback", request.url).toString();
  const authorize = new URL("https://x.com/i/oauth2/authorize");
  authorize.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: callback, scope: "tweet.read tweet.write users.read offline.access", state, code_challenge: challenge, code_challenge_method: "S256" }).toString();
  const response = Response.redirect(authorize);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  response.headers.append("set-cookie", `committed_x_state=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${secure}`);
  response.headers.append("set-cookie", `committed_x_verifier=${verifier}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${secure}`);
  return response;
}
