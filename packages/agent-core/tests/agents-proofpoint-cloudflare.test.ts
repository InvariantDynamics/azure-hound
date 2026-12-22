import { describe, expect, it } from "vitest";
import type { ToolDefinition } from "@threat-hound/contracts";
import { createInMemoryMigClient } from "@threat-hound/mig-client";
import { buildCloudflareTelemetryQueries, runCloudflareAgent } from "../src/agents/cloudflare.js";
import { buildProofpointTelemetryQueries, runProofpointAgent } from "../src/agents/proofpoint.js";
import { registerMigToolManifest } from "../src/mig-tool-adapter.js";
import { ToolGateway } from "../src/tool-gateway.js";

const principal = { roles: ["Security Reader"], activePimRoles: [] };

function registerMigTool(gateway: ToolGateway, id: string, category: ToolDefinition["category"]): void {
  gateway.registerTool(
    {
      id,
      name: id,
      category,
      description: id,
      permission: { requiredRoles: ["Security Reader"], requiredPimRoles: [], requiresApproval: false, destructive: false },
      capturesEvidence: true,
    },
    async (request) => ({ output: { input: request.input }, evidence: { input: request.input } }),
  );
}

describe("proofpoint agent", () => {
  it("builds bounded MIG telemetry queries", () => {
    const queries = buildProofpointTelemetryQueries({
      emails: ["evil@example.com"],
      domains: ["bad.example"],
      urls: ["https://bad.example/a"],
      ips: ["203.0.113.10"],
      hashes: ["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
    });

    expect(queries.map((query) => query.kind)).toEqual(["message-verdicts", "click-events", "quarantine-state", "smart-search"]);
    expect(queries.every((query) => query.toolId.startsWith("mig.search_proofpoint_"))).toBe(true);
  });

  it("uses the tool gateway and captures MIG evidence", async () => {
    const gateway = new ToolGateway({ now: () => 1, evidenceCapture: async (input) => [`ev-${input.toolId}`] });
    for (const toolId of buildProofpointTelemetryQueries({ emails: ["evil@example.com"], domains: [], urls: [], ips: [], hashes: [] }).map((query) => query.toolId)) {
      registerMigTool(gateway, toolId, "proofpoint");
    }

    const result = await runProofpointAgent({
      caseId: "case-1",
      iocs: { emails: ["evil@example.com"], domains: [], urls: [], ips: [], hashes: [] },
      gateway,
      principal,
      migInstanceId: "mig-case-1",
      reason: "Review Proofpoint telemetry for suspicious sender",
      exposureLevel: 1,
    });

    expect(result.evidenceIds).toHaveLength(4);
    expect(result.blockedQueries).toEqual([]);
    expect(gateway.getAuditEntries().map((entry) => entry.requestedBy)).toEqual([
      "agent:proofpoint",
      "agent:proofpoint",
      "agent:proofpoint",
      "agent:proofpoint",
    ]);
  });

  it("propagates evidence from real MIG tools", async () => {
    const migClient = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });
    const instance = await migClient.startInstance({ caseId: "case-1", profileId: "enterprise-sensitive", sources: ["proofpoint"] });
    const gateway = new ToolGateway({ now: () => 1 });
    registerMigToolManifest(gateway, migClient, instance.toolManifest);

    const result = await runProofpointAgent({
      caseId: "case-1",
      iocs: { emails: ["evil@example.com"], domains: [], urls: [], ips: [], hashes: [] },
      gateway,
      principal: { roles: [], activePimRoles: [] },
      migInstanceId: instance.id,
      reason: "Review Proofpoint telemetry for suspicious sender",
      exposureLevel: 1,
    });

    expect(result.evidenceIds).toEqual(["E-001", "E-002", "E-003", "E-004"]);
    expect(result.blockedQueries).toEqual([]);
  });
});

describe("cloudflare agent", () => {
  it("builds query-mode and ingested-history MIG telemetry queries", () => {
    const queryMode = buildCloudflareTelemetryQueries({
      iocs: { emails: [], domains: ["bad.example"], urls: ["https://bad.example/a"], ips: [], hashes: [] },
      mode: "query",
      accountId: "acct-1",
      zoneId: "zone-1",
    });
    const historyMode = buildCloudflareTelemetryQueries({
      iocs: { emails: [], domains: ["bad.example"], urls: [], ips: [], hashes: [] },
      mode: "ingested-history",
    });

    expect(queryMode.map((query) => query.kind)).toEqual(["waf-events", "security-analytics", "gateway-logs", "access-logs"]);
    expect(queryMode[0].input).toMatchObject({ mode: "query", accountId: "acct-1", zoneId: "zone-1" });
    expect(historyMode[0].input).toMatchObject({ mode: "ingested-history" });
  });

  it("uses the tool gateway for Cloudflare telemetry", async () => {
    const gateway = new ToolGateway({ now: () => 1, evidenceCapture: async (input) => [`ev-${input.toolId}`] });
    for (const toolId of buildCloudflareTelemetryQueries({ iocs: { emails: [], domains: ["bad.example"], urls: [], ips: [], hashes: [] } }).map((query) => query.toolId)) {
      registerMigTool(gateway, toolId, "cloudflare");
    }

    const result = await runCloudflareAgent({
      caseId: "case-1",
      iocs: { emails: [], domains: ["bad.example"], urls: [], ips: [], hashes: [] },
      mode: "ingested-history",
      gateway,
      principal,
      migInstanceId: "mig-case-1",
      reason: "Review Cloudflare telemetry for suspicious domain",
      exposureLevel: 1,
    });

    expect(result.evidenceIds).toHaveLength(4);
    expect(result.summary).toContain("ingested-history");
    expect(result.blockedQueries).toEqual([]);
  });

  it("propagates evidence from real MIG tools", async () => {
    const migClient = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });
    const instance = await migClient.startInstance({ caseId: "case-1", profileId: "standard-enterprise", sources: ["cloudflare"] });
    const gateway = new ToolGateway({ now: () => 1 });
    registerMigToolManifest(gateway, migClient, instance.toolManifest);

    const result = await runCloudflareAgent({
      caseId: "case-1",
      iocs: { emails: [], domains: ["bad.example"], urls: [], ips: [], hashes: [] },
      mode: "ingested-history",
      gateway,
      principal: { roles: [], activePimRoles: [] },
      migInstanceId: instance.id,
      reason: "Review Cloudflare telemetry for suspicious domain",
      exposureLevel: 1,
    });

    expect(result.evidenceIds).toEqual(["E-001", "E-002", "E-003", "E-004"]);
    expect(result.blockedQueries).toEqual([]);
  });
});
