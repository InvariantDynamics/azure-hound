import { describe, expect, it } from "vitest";

import type { ProviderFinding, RemediationRecommendation, SecurityEvidenceEvent } from "./security.js";

describe("security provider contracts", () => {
  it("accepts security evidence event assignments", () => {
    const event = {
      provider: "azure",
      source: "microsoft-defender",
      eventType: "alert",
      occurredAt: "2026-05-08T12:00:00.000Z",
      subject: {
        kind: "subscription",
        externalId: "sub-123",
        name: "subscription-123",
      },
      actor: null,
      target: {
        kind: "resource",
        externalId: "res-456",
      },
      ip: "203.0.113.10",
      domain: "example.com",
      url: "https://example.com/findings/1",
      resourceExternalId: "res-456",
      correlationIds: ["corr-1", "corr-2"],
      severity: "High",
      raw: {
        sourceSystem: "defender",
      },
    } satisfies SecurityEvidenceEvent;

    expect(event.provider).toBe("azure");
    expect(event.correlationIds).toHaveLength(2);
  });

  it("accepts provider finding assignments", () => {
    const remediation: RemediationRecommendation = {
      summary: "Review the exposed resource",
      rationale: "The finding indicates a high-confidence exposure",
      playbookSlug: "azure-exposure-review",
      validationSteps: ["Review evidence", "Confirm exposure", "Document closure"],
      references: ["https://example.com/playbook"],
      metadata: {
        owner: "secops",
      },
    };

    const finding = {
      provider: "cloudflare",
      resourceExternalId: "zone-789",
      findingKey: "cloudflare.dns.missing-dmarc",
      title: "Missing DMARC record",
      severity: "Medium",
      status: "open",
      evidence: [
        {
          provider: "cloudflare",
          source: "gateway",
          eventType: "dns-query",
          occurredAt: "2026-05-08T12:01:00.000Z",
          subject: "user@example.com",
          actor: null,
          target: null,
          ip: null,
          domain: "example.com",
          url: null,
          resourceExternalId: "zone-789",
          correlationIds: ["corr-9"],
          severity: "Medium",
          raw: {},
        },
      ],
      remediation,
    } satisfies ProviderFinding;

    expect(finding.remediation?.validationSteps).toContain("Review evidence");
    expect(finding.evidence[0].provider).toBe("cloudflare");
  });
});
