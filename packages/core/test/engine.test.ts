import { describe, expect, it } from "vitest";
import { analyzeChanges, findSafetyWarnings } from "../src/index.js";

describe("Committed decision engine", () => {
  it("favors user-facing features", async () => {
    const result = await analyzeChanges({ commits: [{ message: "feat: add team activity feed" }] });
    expect(result.shouldPost).toBe(true);
    expect(result.category).toBe("feature");
    expect(result.post).not.toMatch(/^Shipped\b/);
  });

  it("suppresses noisy maintenance", async () => {
    const result = await analyzeChanges({ commits: [{ message: "chore: formatting and typo fixes" }] });
    expect(result.shouldPost).toBe(false);
  });

  it("blocks secrets before analysis", () => {
    expect(findSafetyWarnings({ commits: [{ message: "api_key=sk-abcdefghijklmnopqrstuvwxyz123456" }] })).toHaveLength(1);
  });

  it("removes repository names and dash punctuation from generated posts", async () => {
    const result = await analyzeChanges(
      { repository: "owner/private-repo", commits: [{ message: "feat: improve filtering" }] },
      {},
      {
        decide: async () => ({ score: 90, category: "feature", reason: "Useful feature", angle: "progress", sensitive: false }),
        generate: async () => "Improved filtering on owner/private-repo — less noise.",
      },
    );
    expect(result.post).toBe("Improved filtering, less noise.");
  });

  it("writes a useful local fallback for signal filtering", async () => {
    const result = await analyzeChanges({ commits: [{ message: "feat: add smart filtering for low-signal commits" }] });
    expect(result.post).toContain("Not every code change needs a post");
    expect(result.post).toContain("routine work");
  });

  it("uses the approval workflow as the default preview example", async () => {
    const result = await analyzeChanges({ commits: [{ message: "feat: add an approval queue with edit and reject actions before publishing generated posts" }] });
    expect(result.post).toBe("Generated posts can now be reviewed before they go out. Automation handles the draft, while the final call stays with the builder.");
  });
});
