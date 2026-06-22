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

export function createAdapter(provider: string, env: NodeJS.ProcessEnv = process.env): SocialAdapter {
  if (provider === "dry-run") return new DryRunAdapter();
  if (provider === "bluesky") {
    if (!env.BLUESKY_IDENTIFIER || !env.BLUESKY_APP_PASSWORD) throw new Error("Bluesky needs BLUESKY_IDENTIFIER and BLUESKY_APP_PASSWORD.");
    return new BlueskyAdapter(env.BLUESKY_IDENTIFIER, env.BLUESKY_APP_PASSWORD);
  }
  throw new Error(`Unsupported provider: ${provider}. Use dry-run or bluesky.`);
}
