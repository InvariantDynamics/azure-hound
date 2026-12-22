import { describe, expect, it } from "vitest";
import type { SecurityEvidenceEvent } from "@threat-hound/contracts";
import { renderCloudflareEventsMarkdownReport } from "../../src/providers/cloudflare/reports/events-markdown.js";

function makeEvent(overrides: Partial<SecurityEvidenceEvent>): SecurityEvidenceEvent {
  return {
    provider: "cloudflare",
    source: "cloudflare-gateway-search",
    eventType: "dns",
    occurredAt: "2026-05-09T00:00:00.000Z",
    subject: null,
    actor: null,
    target: null,
    ip: "203.0.113.10",
    domain: "app.example.com",
    url: null,
    resourceExternalId: "zone-1",
    correlationIds: ["ray-1", "policy-1"],
    severity: "Low",
    raw: {},
    ...overrides,
  };
}

describe("renderCloudflareEventsMarkdownReport", () => {
  it("renders expected headings and required columns", () => {
    const report = renderCloudflareEventsMarkdownReport([makeEvent({})], {
      scopeLabel: "Cloudflare gateway events",
      generatedAt: "2026-01-01T00:00:00.000Z",
    });

    expect(report).toContain("# Cloudflare Event Report");
    expect(report).toContain("- **Scope**: Cloudflare gateway events");
    expect(report).toContain("- **Generated At**: 2026-01-01T00:00:00.000Z");
    expect(report).toContain(
      "| occurredAt | source | eventType | severity | resourceExternalId | domain | ip | correlationIds |",
    );
    expect(report).toContain("cloudflare-gateway-search");
    expect(report).toContain("ray-1;policy-1");
  });

  it("orders events deterministically by occurredAt desc then source/eventType/resource", () => {
    const report = renderCloudflareEventsMarkdownReport([
      makeEvent({
        occurredAt: "2026-05-08T00:00:00.000Z",
        source: "z-source",
        eventType: "z-event",
        resourceExternalId: "zone-9",
      }),
      makeEvent({
        occurredAt: "2026-05-09T00:00:00.000Z",
        source: "a-source",
        eventType: "a-event",
        resourceExternalId: "zone-1",
      }),
    ]);

    const firstIndex = report.indexOf("a-source");
    const secondIndex = report.indexOf("z-source");
    expect(firstIndex).toBeGreaterThan(-1);
    expect(secondIndex).toBeGreaterThan(-1);
    expect(firstIndex).toBeLessThan(secondIndex);
  });
});
