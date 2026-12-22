import { describe, expect, it } from "vitest";
import type { ActionProposal, ActionType } from "./actions.js";

describe("action proposal contracts", () => {
  it("defines supported action types", () => {
    const actionTypes: readonly ActionType[] = [
      "block-sender",
      "block-url",
      "purge-message",
      "quarantine-release",
      "disable-account",
      "force-password-reset",
      "isolate-device",
      "cloudflare-waf-rule",
      "cloudflare-gateway-block",
      "azure-remediation",
      "create-detection",
    ];

    expect(actionTypes).toContain("cloudflare-gateway-block");
    expect(actionTypes).toContain("azure-remediation");
    expect(actionTypes).toHaveLength(11);
  });

  it("supports approval-gated proposal shape", () => {
    const proposal: ActionProposal = {
      id: "action-1",
      caseId: "case-1",
      proposedByAgent: "agent:report-writer",
      actionType: "block-url",
      risk: "medium",
      requiresApproval: true,
      requiredRole: "Security Operator",
      requiredPimRole: "Security Administrator",
      rationale: "URL observed in malicious click evidence.",
      supportingEvidenceIds: ["ev-1"],
      executionStatus: "proposed",
      createdAt: "2026-01-01T00:00:00.000Z",
    };

    expect(proposal.requiresApproval).toBe(true);
    expect(proposal.supportingEvidenceIds).toEqual(["ev-1"]);
  });
});
