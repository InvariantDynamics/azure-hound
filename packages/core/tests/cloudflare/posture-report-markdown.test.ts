import { describe, expect, it } from "vitest";
import type { ProviderFinding } from "@threat-hound/contracts";
import { renderCloudflarePostureMarkdownReport } from "../../src/providers/cloudflare/reports/markdown.js";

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

describe("renderCloudflarePostureMarkdownReport", () => {
  it("renders expected sections and columns", () => {
    const report = renderCloudflarePostureMarkdownReport([makeFinding({})], {
      scopeLabel: "Cloudflare posture sample",
      generatedAt: "2026-01-01T00:00:00.000Z",
    });

    expect(report).toContain("# Cloudflare Posture Assessment");
    expect(report).toContain("- **Scope**: Cloudflare posture sample");
    expect(report).toContain("- **Generated At**: 2026-01-01T00:00:00.000Z");
    expect(report).toContain("| findingKey | title | severity | status | resourceExternalId | evidenceSummary |");
    expect(report).toContain("cloudflare.test.finding");
  });

  it("orders findings deterministically", () => {
    const report = renderCloudflarePostureMarkdownReport([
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

    const criticalIndex = report.indexOf("cloudflare.a");
    const highIndex = report.indexOf("cloudflare.b");
    expect(criticalIndex).toBeGreaterThan(-1);
    expect(highIndex).toBeGreaterThan(-1);
    expect(criticalIndex).toBeLessThan(highIndex);
  });
});
