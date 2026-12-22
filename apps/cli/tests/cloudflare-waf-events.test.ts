import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const tmpFile = "/tmp/threat-hound-cloudflare-waf-events.csv";

const createCloudflareClientMock = vi.fn(() => ({ mocked: true }));
const searchCloudflareWafEventsMock = vi.fn(async () => []);
const renderCloudflareEventsMarkdownReportMock = vi.fn(() => "# Cloudflare Event Report\n");
const renderCloudflareEventsCsvReportMock = vi.fn(
  () => "generatedAt,occurredAt,source,eventType,severity,resourceExternalId,domain,ip,correlationIds\n",
);

vi.mock("@threat-hound/core", async () => {
  const actual = await vi.importActual<typeof import("@threat-hound/core")>("@threat-hound/core");
  return {
    ...actual,
    createCloudflareClient: createCloudflareClientMock,
    searchCloudflareWafEvents: searchCloudflareWafEventsMock,
    renderCloudflareEventsMarkdownReport: renderCloudflareEventsMarkdownReportMock,
    renderCloudflareEventsCsvReport: renderCloudflareEventsCsvReportMock,
  };
});

function cleanup(): void {
  if (existsSync(tmpFile)) {
    unlinkSync(tmpFile);
  }
}

describe("cloudflare waf events command", () => {
  beforeEach(() => {
    process.env.CLOUDFLARE_API_TOKEN = "token-test";
    cleanup();
    createCloudflareClientMock.mockClear();
    searchCloudflareWafEventsMock.mockClear();
    renderCloudflareEventsMarkdownReportMock.mockClear();
    renderCloudflareEventsCsvReportMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("prints markdown report by default", async () => {
    const { run } = await import("../src/index.js");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["cloudflare", "waf", "events", "--zone", "zone-1"]);

    expect(code).toBe(0);
    expect(createCloudflareClientMock).toHaveBeenCalledWith({ auth: { apiToken: "token-test" } });
    expect(searchCloudflareWafEventsMock).toHaveBeenCalledWith(
      { mocked: true },
      { kind: "waf", zoneId: "zone-1" },
      { limit: undefined },
    );
    expect(renderCloudflareEventsMarkdownReportMock).toHaveBeenCalled();
    expect(logSpy.mock.calls[0][0]).toContain("# Cloudflare Event Report");

    logSpy.mockRestore();
  });

  it("supports csv format and forwards filter flags", async () => {
    const { run } = await import("../src/index.js");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "waf",
      "events",
      "--zone",
      "zone-2",
      "--ip",
      "203.0.113.8",
      "--rule-id",
      "rule-55",
      "--action",
      "block",
      "--occurred-after",
      "2026-05-08T00:00:00.000Z",
      "--occurred-before",
      "2026-05-09T00:00:00.000Z",
      "--limit",
      "9",
      "--format",
      "csv",
    ]);

    expect(code).toBe(0);
    expect(searchCloudflareWafEventsMock).toHaveBeenCalledWith(
      { mocked: true },
      {
        kind: "waf",
        zoneId: "zone-2",
        ip: "203.0.113.8",
        ruleId: "rule-55",
        action: "block",
        occurredAfter: "2026-05-08T00:00:00.000Z",
        occurredBefore: "2026-05-09T00:00:00.000Z",
        limit: 9,
      },
      { limit: 9 },
    );
    expect(renderCloudflareEventsCsvReportMock).toHaveBeenCalled();
    expect(logSpy.mock.calls[0][0]).toContain("generatedAt,occurredAt,source,eventType");

    logSpy.mockRestore();
  });

  it("writes report to file when --output is provided", async () => {
    const { run } = await import("../src/index.js");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "waf",
      "events",
      "--zone",
      "zone-3",
      "--format",
      "csv",
      "--output",
      tmpFile,
    ]);

    expect(code).toBe(0);
    expect(logSpy.mock.calls[0][0]).toBe(`Report written to ${tmpFile}`);
    expect(existsSync(tmpFile)).toBe(true);
    expect(readFileSync(tmpFile, "utf-8")).toContain(
      "generatedAt,occurredAt,source,eventType,severity,resourceExternalId,domain,ip,correlationIds",
    );

    logSpy.mockRestore();
  });

  it("returns error for invalid format", async () => {
    const { run } = await import("../src/index.js");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "waf",
      "events",
      "--zone",
      "zone-1",
      "--format",
      "json",
    ]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown format");

    errorSpy.mockRestore();
  });
});
