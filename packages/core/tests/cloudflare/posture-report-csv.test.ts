import { describe, expect, it } from "vitest";
import type { ProviderFinding } from "@threat-hound/contracts";
import { renderCloudflarePostureCsvReport } from "../../src/providers/cloudflare/reports/csv.js";

function makeFinding(overrides: Partial<ProviderFinding>): ProviderFinding {
  return {
    provider: "cloudflare",
    resourceExternalId: "zone-1",
    findingKey: "cloudflare.test.finding",
    title: "Test finding",
    severity: "Low",
    status: "open",
    evidence: [
      {
        provider: "cloudflare",
        source: "cloudflare-test",
        eventType: "cloudflare.test.finding",
        occurredAt: "2026-05-09T00:00:00.000Z",
        subject: null,
        actor: null,
        target: null,
        ip: null,
        domain: null,
        url: null,
        resourceExternalId: "zone-1",
        correlationIds: [],
        severity: "Low",
        raw: {},
      },
    ],
    remediation: null,
    ...overrides,
  };
}

describe("renderCloudflarePostureCsvReport", () => {
  it("renders stable header and required columns", () => {
    const csv = renderCloudflarePostureCsvReport([makeFinding({})], {
      generatedAt: "2026-01-01T00:00:00.000Z",
    });

    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "generatedAt,findingKey,title,severity,status,resourceExternalId,evidenceSummary",
    );
    expect(lines[1]).toContain("\"2026-01-01T00:00:00.000Z\"");
    expect(lines[1]).toContain("\"cloudflare.test.finding\"");
    expect(lines[1]).toContain("\"open\"");
    expect(lines[1]).toContain("\"zone-1\"");
  });

  it("orders rows deterministically", () => {
    const csv = renderCloudflarePostureCsvReport([
      makeFinding({
        findingKey: "cloudflare.b",
        severity: "High",
        title: "B finding",
      }),
      makeFinding({
        findingKey: "cloudflare.a",
        severity: "Critical",
        title: "A finding",
      }),
    ]);

    const lines = csv.split("\n");
    expect(lines[1]).toContain("\"cloudflare.a\"");
    expect(lines[2]).toContain("\"cloudflare.b\"");
  });
});
