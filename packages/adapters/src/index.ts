export interface PublishResult { provider: string; published: boolean; url?: string; preview: string }
export interface SocialAdapter { publish(post: string): Promise<PublishResult> }

export class DryRunAdapter implements SocialAdapter {
  async publish(post: string): Promise<PublishResult> { return { provider: "dry-run", published: false, preview: post }; }
}

export class BlueskyAdapter implements SocialAdapter {
  constructor(private identifier: string, private appPassword: string) {}
  async publish(post: string): Promise<PublishResult> {
    const sessionResponse = await fetch("https://bsky.social/xrpc/com.atproto.server.createSession", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: this.identifier, password: this.appPassword }) });
    if (!sessionResponse.ok) throw new Error(`Bluesky authentication failed (${sessionResponse.status})`);
    const session = await sessionResponse.json() as { accessJwt: string; did: string };
    const createdAt = new Date().toISOString();
    const publishResponse = await fetch("https://bsky.social/xrpc/com.atproto.repo.createRecord", { method: "POST", headers: { authorization: `Bearer ${session.accessJwt}`, "content-type": "application/json" }, body: JSON.stringify({ repo: session.did, collection: "app.bsky.feed.post", record: { $type: "app.bsky.feed.post", text: post, createdAt } }) });
    if (!publishResponse.ok) throw new Error(`Bluesky publish failed (${publishResponse.status})`);
    const result = await publishResponse.json() as { uri: string };
    const rkey = result.uri.split("/").pop();
    return { provider: "bluesky", published: true, preview: post, url: `https://bsky.app/profile/${session.did}/post/${rkey}` };
  }
}

export interface XCredentials {
  accessToken: string;
  refreshToken?: string;
  clientId?: string;
  clientSecret?: string;
  onRefresh?: (tokens: { accessToken: string; refreshToken?: string }) => Promise<void> | void;
}

export class XAdapter implements SocialAdapter {
  constructor(private credentials: XCredentials) {}

  private async refresh(): Promise<boolean> {
    const { refreshToken, clientId, clientSecret } = this.credentials;
    if (!refreshToken || !clientId) return false;
    const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
    if (clientSecret) headers.authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
    const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
    if (!clientSecret) body.set("client_id", clientId);
    const response = await fetch("https://api.x.com/2/oauth2/token", { method: "POST", headers, body });
    if (!response.ok) throw new Error(`X token refresh failed (${response.status}): ${await response.text()}`);
    const tokens = await response.json() as { access_token: string; refresh_token?: string };
    this.credentials.accessToken = tokens.access_token;
    this.credentials.refreshToken = tokens.refresh_token ?? refreshToken;
    await this.credentials.onRefresh?.({ accessToken: this.credentials.accessToken, refreshToken: this.credentials.refreshToken });
    return true;
  }

  private async create(post: string): Promise<Response> {
    return fetch("https://api.x.com/2/tweets", {
      method: "POST",
      headers: { authorization: `Bearer ${this.credentials.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ text: post }),
    });
  }

  async publish(post: string): Promise<PublishResult> {
    let response = await this.create(post);
    if (response.status === 401 && await this.refresh()) response = await this.create(post);
    if (!response.ok) throw new Error(`X publish failed (${response.status}): ${await response.text()}`);
    const result = await response.json() as { data: { id: string; text: string } };
    return { provider: "x", published: true, preview: result.data.text, url: `https://x.com/i/web/status/${result.data.id}` };
  }
}

export interface LinkedInCredentials {
  accessToken: string;
  memberId: string;
}

export class LinkedInAdapter implements SocialAdapter {
  constructor(private credentials: LinkedInCredentials) {}

  async publish(post: string): Promise<PublishResult> {
    const response = await fetch("https://api.linkedin.com/rest/posts", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.credentials.accessToken}`,
        "content-type": "application/json",
        "linkedin-version": "202606",
        "x-restli-protocol-version": "2.0.0",
      },
      body: JSON.stringify({
        author: `urn:li:person:${this.credentials.memberId}`,
        commentary: post,
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
    });
    if (!response.ok) throw new Error(`LinkedIn publish failed (${response.status}): ${await response.text()}`);
    const id = response.headers.get("x-restli-id");
    return { provider: "linkedin", published: true, preview: post, url: id ? `https://www.linkedin.com/feed/update/${id}/` : undefined };
  }
}

export function createAdapter(provider: string, env: NodeJS.ProcessEnv = process.env): SocialAdapter {
  if (provider === "dry-run") return new DryRunAdapter();
  if (provider === "bluesky") {
    if (!env.BLUESKY_IDENTIFIER || !env.BLUESKY_APP_PASSWORD) throw new Error("Bluesky needs BLUESKY_IDENTIFIER and BLUESKY_APP_PASSWORD.");
    return new BlueskyAdapter(env.BLUESKY_IDENTIFIER, env.BLUESKY_APP_PASSWORD);
  }
  if (provider === "x") {
    if (!env.X_USER_ACCESS_TOKEN) throw new Error("X needs X_USER_ACCESS_TOKEN from an OAuth 2.0 user authorization.");
    return new XAdapter({ accessToken: env.X_USER_ACCESS_TOKEN, refreshToken: env.X_REFRESH_TOKEN, clientId: env.X_CLIENT_ID, clientSecret: env.X_CLIENT_SECRET });
  }
  if (provider === "linkedin") {
    if (!env.LINKEDIN_ACCESS_TOKEN || !env.LINKEDIN_MEMBER_ID) throw new Error("LinkedIn needs LINKEDIN_ACCESS_TOKEN and LINKEDIN_MEMBER_ID.");
    return new LinkedInAdapter({ accessToken: env.LINKEDIN_ACCESS_TOKEN, memberId: env.LINKEDIN_MEMBER_ID });
  }
  throw new Error(`Unsupported provider: ${provider}. Use dry-run, x, linkedin, or bluesky.`);
}
