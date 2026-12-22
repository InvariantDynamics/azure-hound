import { describe, expect, it, vi } from "vitest";
import { extractIocs, runIntakeAgent } from "../src/agents/intake.js";

describe("intake agent", () => {
  it("extracts IOCs and determines investigation type", async () => {
    const writeEvidence = vi.fn(async () => "ev-intake");
    const result = await runIntakeAgent({
      seeds: [{ kind: "email", value: "sender=evil@example.com url=https://bad.example/a ip=203.0.113.10 hash=d41d8cd98f00b204e9800998ecf8427e" }],
      scope: { providers: ["azure"] },
      writeEvidence,
    });

    expect(result.investigationType).toBe("suspicious-email");
    expect(result.iocs.emails).toContain("evil@example.com");
    expect(result.iocs.urls).toContain("https://bad.example/a");
    expect(result.iocs.ips).toContain("203.0.113.10");
    expect(result.iocs.hashes).toContain("d41d8cd98f00b204e9800998ecf8427e");
    expect(result.evidenceIds).toEqual(["ev-intake"]);
  });

  it("validates missing provider scope", async () => {
    const result = await runIntakeAgent({ seeds: [{ kind: "url", value: "https://bad.example" }], scope: { providers: [] } });

    expect(result.investigationType).toBe("suspicious-url");
    expect(result.validationErrors).toContain("Investigation scope requires at least one provider.");
  });

  it("extracts domains from text", () => {
    expect(extractIocs("visit bad.example").domains).toContain("bad.example");
  });
});
