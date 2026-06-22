import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { loadAutomationSettings, saveAutomationSettings } from "@committed/automation";

const callback = "http://127.0.0.1:8787/callback";
const encode = (value: Buffer) => value.toString("base64url");

function openBrowser(url: string): void {
  const command = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  execFile(command, args, () => undefined);
}

export async function connectX(): Promise<void> {
  const clientId = process.env.X_CLIENT_ID;
  if (!clientId) throw new Error("Set X_CLIENT_ID first. Register http://127.0.0.1:8787/callback in the X developer console.");
  const verifier = encode(randomBytes(48));
  const state = encode(randomBytes(24));
  const challenge = encode(createHash("sha256").update(verifier).digest());
  const authorize = new URL("https://x.com/i/oauth2/authorize");
  authorize.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: callback, scope: "tweet.read tweet.write users.read offline.access", state, code_challenge: challenge, code_challenge_method: "S256" }).toString();

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => { server.close(); reject(new Error("X authorization timed out after five minutes.")); }, 300_000);
    const server = createServer(async (request, response) => {
      try {
        const url = new URL(request.url ?? "/", callback);
        if (url.pathname !== "/callback") { response.writeHead(404).end(); return; }
        if (url.searchParams.get("state") !== state || !url.searchParams.get("code")) throw new Error("Invalid X authorization response.");
        const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
        if (process.env.X_CLIENT_SECRET) headers.authorization = `Basic ${Buffer.from(`${clientId}:${process.env.X_CLIENT_SECRET}`).toString("base64")}`;
        const body = new URLSearchParams({ code: url.searchParams.get("code")!, grant_type: "authorization_code", client_id: clientId, redirect_uri: callback, code_verifier: verifier });
        const tokenResponse = await fetch("https://api.x.com/2/oauth2/token", { method: "POST", headers, body });
        if (!tokenResponse.ok) throw new Error(`X token exchange failed (${tokenResponse.status}): ${await tokenResponse.text()}`);
        const token = await tokenResponse.json() as { access_token: string; refresh_token?: string; expires_in?: number };
        const meResponse = await fetch("https://api.x.com/2/users/me", { headers: { authorization: `Bearer ${token.access_token}` } });
        const me = meResponse.ok ? await meResponse.json() as { data?: { username?: string } } : {};
        const settings = loadAutomationSettings();
        settings.integrations.x = { accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : undefined, username: me.data?.username };
        saveAutomationSettings(settings);
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<h1>Committed is connected to X.</h1><p>You can close this window and return to the terminal.</p>");
        clearTimeout(timeout); server.close(); resolve();
      } catch (error) {
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end(error instanceof Error ? error.message : "Authorization failed.");
        clearTimeout(timeout); server.close(); reject(error);
      }
    });
    server.listen(8787, "127.0.0.1", () => { console.log("Opening X authorization in your browser…"); openBrowser(authorize.toString()); });
    server.on("error", reject);
  });
}
