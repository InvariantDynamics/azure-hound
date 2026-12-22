import { describe, expect, it } from "vitest";
import type { EvidenceItem, EvidenceSource, SourceQuery, ToolInvocation } from "./evidence.js";

describe("evidence contracts", () => {
  it("defines expected evidence sources", () => {
    const sources: readonly EvidenceSource[] = [
      "defender",
      "purview",
      "exchange",
      "proofpoint",
      "okta",
      "cloudflare",
      "crowdstrike",
      "zscaler",
      "azure",
      "osint",
      "internal-docs",
    ];

    expect(sources).toHaveLength(11);
    expect(sources).toContain("cloudflare");
    expect(sources).toContain("proofpoint");
    expect(sources).toContain("okta");
  });

  it("supports evidence items, source queries, and tool invocations", () => {
    const sourceQuery: SourceQuery = {
      id: "query-1",
      caseId: "case-1",
      source: "defender",
      query: "EmailEvents | take 10",
      parameters: { limit: 10 },
      actor: "agent:intake",
      resultCount: 1,
      executedAt: "2026-01-01T00:00:00.000Z",
    };
    const toolInvocation: ToolInvocation = {
      id: "tool-1",
      caseId: "case-1",
      toolName: "defender.email.search",
      toolCategory: "defender",
      requestedBy: "agent:intake",
      status: "succeeded",
      inputSummary: "Search sender",
      outputEvidenceIds: ["ev-1"],
      startedAt: "2026-01-01T00:00:00.000Z",
      completedAt: "2026-01-01T00:01:00.000Z",
    };
    const item: EvidenceItem = {
      id: "ev-1",
      caseId: "case-1",
      source: "defender",
      sourceQueryId: sourceQuery.id,
      toolInvocationId: toolInvocation.id,
      agentId: "agent:intake",
      type: "email-event",
      title: "Email delivered",
      content: { sender: "evil@example.com" },
      sensitivity: "confidential",
      confidence: "high",
      entityIds: ["entity-1"],
      metadata: {},
      observedAt: "2026-01-01T00:00:00.000Z",
      capturedAt: "2026-01-01T00:01:00.000Z",
    };

    expect(item.sourceQueryId).toBe("query-1");
    expect(item.toolInvocationId).toBe("tool-1");
    expect(toolInvocation.outputEvidenceIds).toEqual(["ev-1"]);
  });
});
