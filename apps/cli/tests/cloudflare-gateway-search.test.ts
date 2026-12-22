import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const tmpFile = "/tmp/threat-hound-cloudflare-gateway-search.csv";

const createCloudflareClientMock = vi.fn(() => ({ mocked: true }));
const searchCloudflareGatewayEventsMock = vi.fn(async () => []);
const renderCloudflareEventsMarkdownReportMock = vi.fn(() => "# Cloudflare Event Report\n");
const renderCloudflareEventsCsvReportMock = vi.fn(() => "generatedAt,occurredAt,source,eventType,severity,resourceExternalId,domain,ip,correlationIds\n");

vi.mock("@threat-hound/core", async () => {
  const actual = await vi.importActual<typeof import("@threat-hound/core")>("@threat-hound/core");
  return {
    ...actual,
    createCloudflareClient: createCloudflareClientMock,
    searchCloudflareGatewayEvents: searchCloudflareGatewayEventsMock,
    renderCloudflareEventsMarkdownReport: renderCloudflareEventsMarkdownReportMock,
    renderCloudflareEventsCsvReport: renderCloudflareEventsCsvReportMock,
  };
});

function cleanup(): void {
  if (existsSync(tmpFile)) {
    unlinkSync(tmpFile);
  }
}

describe("cloudflare gateway search command", () => {
  beforeEach(() => {
    process.env.CLOUDFLARE_API_TOKEN = "token-test";
    process.env.CLOUDFLARE_ACCOUNT_ID = "acct-env";
    cleanup();
    createCloudflareClientMock.mockClear();
    searchCloudflareGatewayEventsMock.mockClear();
    renderCloudflareEventsMarkdownReportMock.mockClear();
    renderCloudflareEventsCsvReportMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("prints markdown report by default", async () => {
    const { run } = await import("../src/index.js");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["cloudflare", "gateway", "search", "--account", "acct-123"]);

    expect(code).toBe(0);
    expect(createCloudflareClientMock).toHaveBeenCalledWith({ auth: { apiToken: "token-test" } });
    expect(searchCloudflareGatewayEventsMock).toHaveBeenCalledWith({
      client: { mocked: true },
      accountId: "acct-123",
      filter: { kind: "gateway" },
    });
    expect(renderCloudflareEventsMarkdownReportMock).toHaveBeenCalled();
    expect(logSpy.mock.calls[0][0]).toContain("# Cloudflare Event Report");

    logSpy.mockRestore();
  });

  it("supports csv format and forwards filter flags", async () => {
    const { run } = await import("../src/index.js");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "gateway",
      "search",
      "--account",
      "acct-456",
      "--zone",
      "zone-1",
      "--user",
      "user@example.com",
      "--domain",
      "app.example.com",
      "--ip",
      "203.0.113.9",
      "--action",
      "block",
      "--occurred-after",
      "2026-05-08T00:00:00.000Z",
      "--occurred-before",
      "2026-05-09T00:00:00.000Z",
      "--limit",
      "5",
      "--format",
      "csv",
    ]);

    expect(code).toBe(0);
    expect(searchCloudflareGatewayEventsMock).toHaveBeenCalledWith({
      client: { mocked: true },
      accountId: "acct-456",
      filter: {
        kind: "gateway",
        zoneId: "zone-1",
        userEmail: "user@example.com",
        domain: "app.example.com",
        ip: "203.0.113.9",
        action: "block",
        occurredAfter: "2026-05-08T00:00:00.000Z",
        occurredBefore: "2026-05-09T00:00:00.000Z",
        limit: 5,
      },
    });
    expect(renderCloudflareEventsCsvReportMock).toHaveBeenCalled();
    expect(logSpy.mock.calls[0][0]).toContain("generatedAt,occurredAt,source,eventType");

    logSpy.mockRestore();
  });

  it("writes report to file when --output is provided", async () => {
    const { run } = await import("../src/index.js");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "gateway",
      "search",
      "--account",
      "acct-789",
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
      "gateway",
      "search",
      "--account",
      "acct-123",
      "--format",
      "json",
    ]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown format");

    errorSpy.mockRestore();
  });
});
