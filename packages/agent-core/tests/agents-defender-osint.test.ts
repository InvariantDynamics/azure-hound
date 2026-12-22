import { describe, expect, it } from "vitest";
import { buildDefenderHuntingQueries, runDefenderHunterAgent } from "../src/agents/defender-hunter.js";
import { buildOsintTargets, runOsintAgent } from "../src/agents/osint.js";
import { ToolGateway } from "../src/tool-gateway.js";
import type { ToolDefinition } from "@threat-hound/contracts";

const principal = { roles: ["Security Reader"], activePimRoles: [] };

function registerTool(gateway: ToolGateway, id: string, category: ToolDefinition["category"]): void {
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

describe("defender hunter agent", () => {
  it("builds EmailEvents and UrlClickEvents queries", () => {
    const queries = buildDefenderHuntingQueries({ emails: ["evil@example.com"], domains: ["bad.example"], urls: ["https://bad.example/a"], ips: [], hashes: [] });

    expect(queries.map((query) => query.table)).toEqual(["EmailEvents", "UrlClickEvents"]);
    expect(queries[0].query).toContain("evil@example.com");
  });

  it("uses the tool gateway and captures evidence", async () => {
    const gateway = new ToolGateway({ now: () => 1, evidenceCapture: async () => ["ev-defender"] });
    registerTool(gateway, "defender.advanced-hunting", "defender");

    const result = await runDefenderHunterAgent({
      caseId: "case-1",
      iocs: { emails: ["evil@example.com"], domains: [], urls: [], ips: [], hashes: [] },
      gateway,
      principal,
    });

    expect(result.queries).toHaveLength(1);
    expect(result.evidenceIds).toEqual(["ev-defender"]);
    expect(gateway.getAuditEntries()[0].toolId).toBe("defender.advanced-hunting");
  });
});

describe("osint agent", () => {
  it("redacts internal email data from external targets", () => {
    const targets = buildOsintTargets({ emails: ["employee@example.com"], domains: ["bad.example"], urls: [], ips: ["203.0.113.10"], hashes: [] });

    expect(targets).toEqual(["bad.example", "203.0.113.10"]);
    expect(targets.join(" ")).not.toContain("employee@example.com");
  });

  it("uses the tool gateway for enrichment", async () => {
    const gateway = new ToolGateway({ now: () => 1, evidenceCapture: async () => ["ev-osint"] });
    registerTool(gateway, "osint.enrich", "osint");

    const result = await runOsintAgent({
      caseId: "case-1",
      iocs: { emails: ["employee@example.com"], domains: ["bad.example"], urls: [], ips: [], hashes: [] },
      gateway,
      principal,
    });

    expect(result.targets).toEqual(["bad.example"]);
    expect(result.evidenceIds).toEqual(["ev-osint"]);
  });
});
