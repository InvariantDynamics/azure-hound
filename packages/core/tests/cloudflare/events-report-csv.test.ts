import { describe, expect, it } from "vitest";
import type { SecurityEvidenceEvent } from "@threat-hound/contracts";
import { renderCloudflareEventsCsvReport } from "../../src/providers/cloudflare/reports/events-csv.js";

function makeEvent(overrides: Partial<SecurityEvidenceEvent>): SecurityEvidenceEvent {
  return {
    provider: "cloudflare",
    source: "cloudflare-waf-search",
    eventType: "firewall",
    occurredAt: "2026-05-09T00:00:00.000Z",
    subject: null,
    actor: null,
    target: null,
    ip: "203.0.113.11",
    domain: "api.example.com",
    url: null,
    resourceExternalId: "zone-2",
    correlationIds: ["ray-2", "rule-2"],
    severity: "High",
    raw: {},
    ...overrides,
  };
}

describe("renderCloudflareEventsCsvReport", () => {
  it("renders stable header and required event fields", () => {
    const csv = renderCloudflareEventsCsvReport([makeEvent({})], {
      generatedAt: "2026-01-01T00:00:00.000Z",
    });

    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "generatedAt,occurredAt,source,eventType,severity,resourceExternalId,domain,ip,correlationIds",
    );
    expect(lines[1]).toContain("\"2026-01-01T00:00:00.000Z\"");
    expect(lines[1]).toContain("\"2026-05-09T00:00:00.000Z\"");
    expect(lines[1]).toContain("\"cloudflare-waf-search\"");
    expect(lines[1]).toContain("\"firewall\"");
    expect(lines[1]).toContain("\"zone-2\"");
    expect(lines[1]).toContain("\"api.example.com\"");
    expect(lines[1]).toContain("\"203.0.113.11\"");
    expect(lines[1]).toContain("\"ray-2;rule-2\"");
  });

  it("orders rows deterministically", () => {
    const csv = renderCloudflareEventsCsvReport([
      makeEvent({ occurredAt: "2026-05-08T00:00:00.000Z", source: "z-source" }),
      makeEvent({ occurredAt: "2026-05-09T00:00:00.000Z", source: "a-source" }),
    ]);

    const lines = csv.split("\n");
    expect(lines[1]).toContain("\"a-source\"");
    expect(lines[2]).toContain("\"z-source\"");
  });
});
