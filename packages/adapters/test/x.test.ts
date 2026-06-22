import { afterEach, describe, expect, it, vi } from "vitest";
import { XAdapter } from "../src/index.js";

afterEach(() => vi.unstubAllGlobals());

describe("X adapter", () => {
  it("creates a v2 post with OAuth user context", async () => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { id: "123", text: "Shipped it." } }), { status: 201, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", request);
    const result = await new XAdapter({ accessToken: "user-token" }).publish("Shipped it.");
    expect(request).toHaveBeenCalledWith("https://api.x.com/2/tweets", expect.objectContaining({ method: "POST", headers: expect.objectContaining({ authorization: "Bearer user-token" }), body: JSON.stringify({ text: "Shipped it." }) }));
    expect(result.url).toBe("https://x.com/i/web/status/123");
  });
});
