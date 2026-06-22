import { afterEach, describe, expect, it, vi } from "vitest";
import { LinkedInAdapter } from "../src/index.js";

afterEach(() => vi.unstubAllGlobals());

describe("LinkedIn adapter", () => {
  it("creates a current-version member post", async () => {
    const request = vi.fn().mockResolvedValue(new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:share:123" } }));
    vi.stubGlobal("fetch", request);
    const result = await new LinkedInAdapter({ accessToken: "member-token", memberId: "abc" }).publish("A useful product update.");
    expect(request).toHaveBeenCalledWith("https://api.linkedin.com/rest/posts", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ authorization: "Bearer member-token", "linkedin-version": "202606", "x-restli-protocol-version": "2.0.0" }),
      body: JSON.stringify({ author: "urn:li:person:abc", commentary: "A useful product update.", visibility: "PUBLIC", distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] }, lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false }),
    }));
    expect(result.url).toBe("https://www.linkedin.com/feed/update/urn:li:share:123/");
  });
});
