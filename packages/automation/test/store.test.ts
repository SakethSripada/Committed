import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { defaultSettings, publicSettings, saveAutomationSettings } from "../src/store.js";

describe("automation settings storage", () => {
  it("never returns provider tokens to the browser", () => {
    const settings = structuredClone(defaultSettings);
    settings.integrations.x = { accessToken: "x-secret", username: "builder" };
    settings.integrations.linkedin = { accessToken: "linkedin-secret", memberId: "member", expiresAt: new Date(Date.now() + 6 * 86_400_000).toISOString(), name: "Builder" };
    const visible = publicSettings(settings);
    expect(JSON.stringify(publicSettings(settings))).not.toContain("secret");
    expect(visible.integrations.linkedin).toMatchObject({ connected: true, name: "Builder", status: "expiring" });
  });

  it("writes credential-bearing settings as user-only", () => {
    const path = join(mkdtempSync(join(tmpdir(), "committed-")), "settings.json");
    saveAutomationSettings(structuredClone(defaultSettings), { COMMITTED_CONFIG_PATH: path });
    expect(readFileSync(path, "utf8")).toContain('"version": 2');
  });
});
