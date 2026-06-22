import { afterEach, describe, expect, it, vi } from "vitest";
import { listGithubRepositories } from "../src/github.js";

afterEach(() => vi.unstubAllGlobals());

describe("GitHub repository discovery", () => {
  it("requests all authorized repositories and retains private visibility", async () => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ full_name: "owner/private", private: true, default_branch: "main", pushed_at: null, description: null }]), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", request);
    const repositories = await listGithubRepositories("github-token");
    expect(repositories[0]).toMatchObject({ fullName: "owner/private", private: true });
    expect(request).toHaveBeenCalledWith(expect.stringContaining("visibility=all"), expect.objectContaining({ headers: expect.objectContaining({ authorization: "Bearer github-token", "x-github-api-version": "2026-03-10" }) }));
  });
});
