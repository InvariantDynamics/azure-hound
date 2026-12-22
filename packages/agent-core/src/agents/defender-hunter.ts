import type { ToolGateway, ToolPrincipal } from "../tool-gateway.js";
import type { ExtractedIocs } from "./intake.js";

export interface DefenderHunterInput {
  readonly caseId: string;
  readonly iocs: ExtractedIocs;
  readonly gateway: ToolGateway;
  readonly principal: ToolPrincipal;
}

export interface DefenderQuery {
  readonly table: "EmailEvents" | "UrlClickEvents";
  readonly query: string;
}

function quote(value: string): string {
  return JSON.stringify(value);
}

export function buildDefenderHuntingQueries(iocs: ExtractedIocs): readonly DefenderQuery[] {
  const queries: DefenderQuery[] = [];
  if (iocs.emails.length > 0) {
    queries.push({ table: "EmailEvents", query: `EmailEvents | where SenderFromAddress in (${iocs.emails.map(quote).join(", ")})` });
  }
  if (iocs.urls.length > 0 || iocs.domains.length > 0) {
    const values = [...iocs.urls, ...iocs.domains].map(quote).join(", ");
    queries.push({ table: "UrlClickEvents", query: `UrlClickEvents | where Url in (${values}) or UrlDomain in (${values})` });
  }
  return queries;
}

export async function runDefenderHunterAgent(input: DefenderHunterInput) {
  const queries = buildDefenderHuntingQueries(input.iocs);
  const evidenceIds: string[] = [];
  for (const query of queries) {
    const result = await input.gateway.invoke({
      caseId: input.caseId,
      toolId: "defender.advanced-hunting",
      requestedBy: "agent:defender-hunter",
      input: { table: query.table, query: query.query },
      approved: false,
      principal: input.principal,
    });
    evidenceIds.push(...result.evidenceIds);
  }
  return { queries, evidenceIds, summary: `Executed ${queries.length} Defender hunting queries.` };
}
