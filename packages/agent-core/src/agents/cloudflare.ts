import type { ToolGateway, ToolPrincipal } from "../tool-gateway.js";
import type { MigExposureLevel } from "@threat-hound/contracts";
import type { ExtractedIocs } from "./intake.js";

export type CloudflareAgentMode = "query" | "ingested-history";

export type CloudflareTelemetryKind = "waf-events" | "security-analytics" | "gateway-logs" | "access-logs";

export interface BuildCloudflareTelemetryQueriesInput {
  readonly iocs: ExtractedIocs;
  readonly mode?: CloudflareAgentMode;
  readonly accountId?: string;
  readonly zoneId?: string;
}

export interface CloudflareTelemetryQuery {
  readonly kind: CloudflareTelemetryKind;
  readonly toolId: string;
  readonly input: Readonly<Record<string, unknown>>;
}

export interface CloudflareAgentInput extends BuildCloudflareTelemetryQueriesInput {
  readonly caseId: string;
  readonly gateway: ToolGateway;
  readonly principal: ToolPrincipal;
  readonly migInstanceId: string;
  readonly reason: string;
  readonly exposureLevel: MigExposureLevel;
}

export interface BlockedCloudflareQuery {
  readonly toolId: string;
  readonly error: string;
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values.filter((value) => value.length > 0)));
}

function domainsFromUrls(urls: readonly string[]): readonly string[] {
  return urls.flatMap((url) => {
    try {
      return [new URL(url).hostname.toLowerCase()];
    } catch {
      return [];
    }
  });
}

export function buildCloudflareTelemetryQueries(input: BuildCloudflareTelemetryQueriesInput): readonly CloudflareTelemetryQuery[] {
  const mode = input.mode ?? "query";
  const domains = unique([...input.iocs.domains, ...domainsFromUrls(input.iocs.urls)]);
  const commonInput = {
    mode,
    accountId: input.accountId,
    zoneId: input.zoneId,
    domains,
    ips: input.iocs.ips,
    urls: input.iocs.urls,
    users: input.iocs.emails,
    maxResults: 100,
  };

  return [
    { kind: "waf-events", toolId: "mig.search_cloudflare_waf_events", input: commonInput },
    { kind: "security-analytics", toolId: "mig.search_cloudflare_security_analytics", input: commonInput },
    { kind: "gateway-logs", toolId: "mig.search_cloudflare_gateway_logs", input: commonInput },
    { kind: "access-logs", toolId: "mig.search_cloudflare_access_logs", input: commonInput },
  ];
}

export async function runCloudflareAgent(input: CloudflareAgentInput) {
  const queries = buildCloudflareTelemetryQueries(input);
  const evidenceIds: string[] = [];
  const blockedQueries: BlockedCloudflareQuery[] = [];

  for (const query of queries) {
    const result = await input.gateway.invoke({
      caseId: input.caseId,
      toolId: query.toolId,
      requestedBy: "agent:cloudflare",
      input: { query: query.input, migInstanceId: input.migInstanceId, reason: input.reason, exposureLevel: input.exposureLevel },
      approved: false,
      principal: input.principal,
    });
    evidenceIds.push(...result.evidenceIds);
    if (result.status !== "succeeded") {
      blockedQueries.push({ toolId: query.toolId, error: result.error ?? "Cloudflare query did not succeed." });
    }
  }

  return {
    queries,
    evidenceIds,
    blockedQueries,
    summary: `Executed ${queries.length} Cloudflare MIG telemetry queries in ${input.mode ?? "query"} mode.`,
  };
}
