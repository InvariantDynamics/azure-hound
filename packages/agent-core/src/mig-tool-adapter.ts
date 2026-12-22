import type { MigExposureLevel, MigToolManifest, MigToolManifestEntry, ToolCategory, ToolDefinition } from "@threat-hound/contracts";
import type { MigClient } from "@threat-hound/mig-client";
import type { ToolGateway } from "./tool-gateway.js";

function categoryForTool(tool: MigToolManifestEntry): ToolCategory {
  if (tool.source === "proofpoint" || tool.source === "cloudflare" || tool.source === "osint") {
    return tool.source;
  }
  if (tool.source === "defender" || tool.source === "purview") {
    return "defender";
  }
  return "osint";
}

function getString(input: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const value = input[key];
  return typeof value === "string" ? value : undefined;
}

function getRequiredString(input: Readonly<Record<string, unknown>>, key: string): string {
  const value = getString(input, key);
  if (!value || value.trim().length === 0) {
    const label = key === "reason" ? "reason code" : key;
    throw new Error(`MIG tool call requires ${label}.`);
  }
  return value;
}

function getRequiredExposureLevel(input: Readonly<Record<string, unknown>>): MigExposureLevel {
  const value = input.exposureLevel;
  if (value === 0 || value === 1 || value === 2 || value === 3 || value === 4) {
    return value;
  }
  throw new Error("MIG tool call requires exposureLevel.");
}

function getQuery(input: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const value = input.query;
  return value && typeof value === "object" && !Array.isArray(value) ? value as Readonly<Record<string, unknown>> : input;
}

export function registerMigToolManifest(gateway: ToolGateway, migClient: MigClient, manifest: MigToolManifest): void {
  for (const tool of manifest.tools) {
    if (!tool.allowed) {
      continue;
    }
    const definition: ToolDefinition = {
      id: tool.name,
      name: tool.name,
      category: categoryForTool(tool),
      description: `MIG bounded tool for ${tool.source ?? "case"}`,
      permission: { requiredRoles: [], requiredPimRoles: [], requiresApproval: false, destructive: false },
      capturesEvidence: true,
    };
    gateway.registerTool(definition, async (request) => {
      const migInstanceId = getRequiredString(request.input, "migInstanceId");
      const reason = getRequiredString(request.input, "reason");
      const exposureLevel = getRequiredExposureLevel(request.input);
      const response = await migClient.invokeTool({
        caseId: request.caseId,
        migInstanceId,
        tool: request.toolId,
        query: getQuery(request.input),
        reason,
        actorAgent: request.requestedBy,
        requestedBy: request.requestedBy,
        exposureLevel,
      });
      const output: Readonly<Record<string, unknown>> = {
        evidenceIds: response.evidenceIds,
        summary: response.summary,
        counts: response.counts,
        sensitivity: response.sensitivity,
        exposureLevel: response.exposureLevel,
        nextSuggestedTools: response.nextSuggestedTools,
        trust: response.trust,
        redactionsApplied: response.redactionsApplied,
      };
      return { output, evidence: { evidenceIds: response.evidenceIds, summary: response.summary } };
    });
  }
}
