import { describe, expect, it } from "vitest";
import type { MigEvidenceRecord, MigExposureLevel, MigProfileId, MigToolCallResponse } from "./mig.js";
import { DEFAULT_MIG_PROFILES } from "./mig.js";

describe("MIG contracts", () => {
  it("defines required MIG profiles", () => {
    const profileIds: readonly MigProfileId[] = DEFAULT_MIG_PROFILES.map((profile) => profile.id);

    expect(profileIds).toEqual([
      "public-osint",
      "standard-enterprise",
      "enterprise-sensitive",
      "local-only",
    ]);
    expect(DEFAULT_MIG_PROFILES.find((profile) => profile.id === "standard-enterprise")?.sources).toContain("okta");
    expect(DEFAULT_MIG_PROFILES.find((profile) => profile.id === "enterprise-sensitive")?.requireReasonCode).toBe(true);
  });

  it("supports bounded tool call responses", () => {
    const response: MigToolCallResponse = {
      evidenceIds: ["E-104", "E-105"],
      summary: "14 matching messages found. Recipient identities redacted by policy.",
      counts: { delivered: 11, quarantined: 3 },
      sensitivity: "confidential",
      exposureLevel: 1,
      nextSuggestedTools: ["mig.get_message_timeline", "mig.search_url_clicks"],
      trust: "trusted-internal",
      redactionsApplied: ["recipient-identities"],
    };

    expect(response.evidenceIds).toHaveLength(2);
    expect(response.exposureLevel).toBe(1);
  });

  it("supports MIG evidence records with exposure levels", () => {
    const exposureLevel: MigExposureLevel = 2;
    const record: MigEvidenceRecord = {
      id: "E-219",
      caseId: "IR-1234",
      migInstanceId: "mig-ir-1234-01",
      toolName: "mig.search_cloudflare_gateway_activity",
      source: "cloudflare",
      queryHash: "sha256:abc",
      actorAgent: "agent:cloudflare",
      requestedBy: "analyst@example.com",
      reason: "Determine suspicious domain egress.",
      collectedAt: "2026-01-01T00:00:00.000Z",
      sensitivity: "confidential",
      exposureLevel,
      summary: "Two matching gateway events were found.",
      entities: [],
    };

    expect(record.exposureLevel).toBe(2);
    expect(record.toolName).toContain("mig.");
  });
});
