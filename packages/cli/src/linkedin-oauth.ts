import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { loadAutomationSettings, saveAutomationSettings } from "@committed/automation";

const callback = "http://127.0.0.1:8788/callback";

function openBrowser(url: string): void {
  const command = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  execFile(command, args, () => undefined);
}

export async function connectLinkedIn(): Promise<void> {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET first. Register http://127.0.0.1:8788/callback in LinkedIn Developer Portal.");

  const state = randomBytes(24).toString("base64url");
  const authorize = new URL("https://www.linkedin.com/oauth/v2/authorization");
  authorize.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: callback, scope: "openid profile w_member_social", state }).toString();

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => { server.close(); reject(new Error("LinkedIn authorization timed out after five minutes.")); }, 300_000);
    const server = createServer(async (request, response) => {
      try {
        const url = new URL(request.url ?? "/", callback);
        if (url.pathname !== "/callback") { response.writeHead(404).end(); return; }
        if (url.searchParams.get("state") !== state || !url.searchParams.get("code")) throw new Error("Invalid LinkedIn authorization response.");
        const tokenResponse = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ grant_type: "authorization_code", code: url.searchParams.get("code")!, client_id: clientId, client_secret: clientSecret, redirect_uri: callback }),
        });
        if (!tokenResponse.ok) throw new Error(`LinkedIn token exchange failed (${tokenResponse.status}): ${await tokenResponse.text()}`);
        const token = await tokenResponse.json() as { access_token: string; expires_in: number };
        const profileResponse = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { authorization: `Bearer ${token.access_token}` } });
        if (!profileResponse.ok) throw new Error(`LinkedIn profile request failed (${profileResponse.status}): ${await profileResponse.text()}`);
        const profile = await profileResponse.json() as { sub: string; name?: string };
        const settings = loadAutomationSettings();
        settings.integrations.linkedin = { accessToken: token.access_token, memberId: profile.sub, name: profile.name, expiresAt: new Date(Date.now() + token.expires_in * 1000).toISOString() };
        saveAutomationSettings(settings);
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<h1>Committed is connected to LinkedIn.</h1><p>You can close this window and return to the terminal.</p>");
        clearTimeout(timeout); server.close(); resolve();
      } catch (error) {
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end(error instanceof Error ? error.message : "Authorization failed.");
        clearTimeout(timeout); server.close(); reject(error);
      }
    });
    server.listen(8788, "127.0.0.1", () => { console.log("Opening LinkedIn authorization in your browser…"); openBrowser(authorize.toString()); });
    server.on("error", reject);
  });
}
