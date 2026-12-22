import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDefaultMigClientForTests } from "@threat-hound/mig-client";
import { formatMigProfiles, formatMigStatus, formatMigTools, run } from "../src/index.js";

describe("mig command", () => {
  beforeEach(() => {
    resetDefaultMigClientForTests();
  });

  it("lists MIG profiles", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["mig", "profiles", "list"]);

    expect(code).toBe(0);
    expect(logSpy.mock.calls[0][0]).toContain("enterprise-sensitive");
    expect(logSpy.mock.calls[0][0]).toContain("local-only");

    logSpy.mockRestore();
  });

  it("starts, shows, lists tools, and stops a case-scoped MIG instance", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    expect(await run(["mig", "start", "--case", "IR-1234", "--profile", "standard-enterprise", "--sources", "defender,proofpoint,cloudflare", "--ttl", "4h"])).toBe(0);
    expect(logSpy.mock.calls[0][0]).toContain("MIG instance started");

    logSpy.mockClear();
    expect(await run(["mig", "status", "--case", "IR-1234"])).toBe(0);
    expect(logSpy.mock.calls[0][0]).toContain("profile: standard-enterprise");

    logSpy.mockClear();
    expect(await run(["mig", "tools", "--case", "IR-1234"])).toBe(0);
    expect(logSpy.mock.calls[0][0]).toContain("mig.search_proofpoint_message_verdicts");
    expect(logSpy.mock.calls[0][0]).toContain("mig.read_raw_email_body\tfalse");

    logSpy.mockClear();
    expect(await run(["mig", "stop", "--case", "IR-1234"])).toBe(0);
    expect(logSpy.mock.calls[0][0]).toContain("MIG instance stopped");

    logSpy.mockRestore();
  });

  it("rejects sources that are outside the selected profile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["mig", "start", "--case", "IR-1234", "--profile", "public-osint", "--sources", "proofpoint"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("not allowed by profile public-osint");

    errorSpy.mockRestore();
  });
});

describe("mig formatters", () => {
  it("formats profiles, status, and tools", () => {
    const profileText = formatMigProfiles([
      {
        id: "public-osint",
        sensitivity: "public",
        runtime: "control-plane",
        sources: ["osint"],
        externalDataAllowed: "allow",
        rawDataAllowed: "none",
        piiRedaction: true,
        requireReasonCode: false,
        requireCaseBinding: true,
        networkEgress: "allow-listed",
        defaultExposureLevel: 1,
        maxExposureLevel: 2,
        defaultMaxResults: 100,
      },
    ]);
    const statusText = formatMigStatus({
      id: "mig-case-1",
      caseId: "case-1",
      profileId: "public-osint",
      status: "running",
      sensitivity: "public",
      sources: ["osint"],
      createdAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2026-01-01T04:00:00.000Z",
      toolManifest: { caseId: "case-1", migInstanceId: "mig-case-1", profileId: "public-osint", tools: [] },
    });
    const toolsText = formatMigTools([{ name: "mig.enrich_domain_private", allowed: true, source: "osint", exposureLevel: 1, maxResults: 50 }]);

    expect(profileText).toContain("public-osint");
    expect(statusText).toContain("MIG INSTANCE mig-case-1");
    expect(toolsText).toContain("mig.enrich_domain_private\ttrue\tosint\t1\t50");
  });
});
