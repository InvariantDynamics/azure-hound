import type { ToolGateway, ToolPrincipal } from "../tool-gateway.js";
import type { ExtractedIocs } from "./intake.js";

export interface OsintAgentInput {
  readonly caseId: string;
  readonly iocs: ExtractedIocs;
  readonly gateway: ToolGateway;
  readonly principal: ToolPrincipal;
}

export function buildOsintTargets(iocs: ExtractedIocs): readonly string[] {
  return Array.from(new Set([...iocs.domains, ...iocs.ips, ...iocs.urls, ...iocs.hashes]));
}

export async function runOsintAgent(input: OsintAgentInput) {
  const targets = buildOsintTargets(input.iocs);
  const evidenceIds: string[] = [];
  for (const target of targets) {
    const result = await input.gateway.invoke({
      caseId: input.caseId,
      toolId: "osint.enrich",
      requestedBy: "agent:osint",
      input: { target },
      approved: false,
      principal: input.principal,
    });
    evidenceIds.push(...result.evidenceIds);
  }
  return { targets, evidenceIds, summary: `Enriched ${targets.length} OSINT targets.` };
}
