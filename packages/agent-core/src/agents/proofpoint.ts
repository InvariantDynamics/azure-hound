import type { ToolGateway, ToolPrincipal } from "../tool-gateway.js";
import type { MigExposureLevel } from "@threat-hound/contracts";
import type { ExtractedIocs } from "./intake.js";

export type ProofpointTelemetryKind = "message-verdicts" | "click-events" | "quarantine-state" | "smart-search";

export interface ProofpointTelemetryQuery {
  readonly kind: ProofpointTelemetryKind;
  readonly toolId: string;
  readonly input: Readonly<Record<string, unknown>>;
}

export interface ProofpointAgentInput {
  readonly caseId: string;
  readonly iocs: ExtractedIocs;
  readonly gateway: ToolGateway;
  readonly principal: ToolPrincipal;
  readonly migInstanceId: string;
  readonly reason: string;
  readonly exposureLevel: MigExposureLevel;
}

export interface BlockedProofpointQuery {
  readonly toolId: string;
  readonly error: string;
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values.filter((value) => value.length > 0)));
}

export function buildProofpointTelemetryQueries(iocs: ExtractedIocs): readonly ProofpointTelemetryQuery[] {
  const indicators = unique([...iocs.emails, ...iocs.domains, ...iocs.urls, ...iocs.ips, ...iocs.hashes]);
  if (indicators.length === 0) {
    return [];
  }

  return [
    {
      kind: "message-verdicts",
      toolId: "mig.search_proofpoint_message_verdicts",
      input: { senders: iocs.emails, domains: iocs.domains, urls: iocs.urls, maxResults: 100 },
    },
    {
      kind: "click-events",
      toolId: "mig.search_proofpoint_click_events",
      input: { urls: iocs.urls, domains: iocs.domains, ips: iocs.ips, maxResults: 100 },
    },
    {
      kind: "quarantine-state",
      toolId: "mig.search_proofpoint_quarantine_state",
      input: { senders: iocs.emails, hashes: iocs.hashes, maxResults: 100 },
    },
    {
      kind: "smart-search",
      toolId: "mig.search_proofpoint_smart_search",
      input: { indicators, maxResults: 100 },
    },
  ];
}

export async function runProofpointAgent(input: ProofpointAgentInput) {
  const queries = buildProofpointTelemetryQueries(input.iocs);
  const evidenceIds: string[] = [];
  const blockedQueries: BlockedProofpointQuery[] = [];

  for (const query of queries) {
    const result = await input.gateway.invoke({
      caseId: input.caseId,
      toolId: query.toolId,
      requestedBy: "agent:proofpoint",
      input: { query: query.input, migInstanceId: input.migInstanceId, reason: input.reason, exposureLevel: input.exposureLevel },
      approved: false,
      principal: input.principal,
    });
    evidenceIds.push(...result.evidenceIds);
    if (result.status !== "succeeded") {
      blockedQueries.push({ toolId: query.toolId, error: result.error ?? "Proofpoint query did not succeed." });
    }
  }

  return {
    queries,
    evidenceIds,
    blockedQueries,
    summary: `Executed ${queries.length} Proofpoint MIG telemetry queries.`,
  };
}
