import { describe, expect, it } from "vitest";
import {
  INVESTIGATION_CASE_TYPES,
  type InvestigationCase,
  type InvestigationCaseType,
  type InvestigationSeed,
  type SwarmRunRef,
} from "./case.js";

describe("investigation case contracts", () => {
  it("defines all supported case types", () => {
    const caseTypes: readonly InvestigationCaseType[] = INVESTIGATION_CASE_TYPES;

    expect(caseTypes).toHaveLength(14);
    expect(caseTypes).toContain("cloudflare-waf");
    expect(caseTypes).toContain("azure-exposure");
    expect(caseTypes).toContain("insider-threat");
    expect(caseTypes).toContain("internal-fraud");
    expect(caseTypes).toContain("external-fraud");
    expect(caseTypes).toContain("business-email-compromise");
    expect(caseTypes).toContain("malware-execution");
    expect(caseTypes).toContain("dlp-incident");
  });

  it("supports case, seed, and swarm run references", () => {
    const swarmRunRef: SwarmRunRef = {
      runId: "run-1",
      swarm: "quick-mail-triage",
      status: "queued",
    };
    const seed: InvestigationSeed = {
      id: "seed-1",
      caseId: "case-1",
      kind: "email",
      value: "sender=evil@example.com",
      metadata: { header: "x-threat" },
      observedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    const investigationCase: InvestigationCase = {
      id: "case-1",
      type: "suspicious-email",
      severity: "high",
      status: "open",
      title: "Suspicious email",
      ticketId: "IR-1234",
      scope: {
        providers: ["azure", "cloudflare"],
        tenantIds: ["tenant-1"],
        timeRange: {
          from: "2026-01-01T00:00:00.000Z",
          to: "2026-01-01T01:00:00.000Z",
        },
      },
      seedIds: [seed.id],
      swarmRunRefs: [swarmRunRef],
      metadata: {},
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    expect(investigationCase.scope.providers).toEqual(["azure", "cloudflare"]);
    expect(investigationCase.seedIds).toEqual(["seed-1"]);
    expect(investigationCase.swarmRunRefs[0].swarm).toBe("quick-mail-triage");
  });
});
