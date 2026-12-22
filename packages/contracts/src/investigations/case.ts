import type { ProviderId } from "../providers/provider.js";

export const INVESTIGATION_CASE_TYPES = [
  "suspicious-email",
  "suspicious-url",
  "account-compromise",
  "endpoint-alert",
  "cloudflare-waf",
  "azure-exposure",
  "data-exfiltration",
  "insider-threat",
  "internal-fraud",
  "external-fraud",
  "business-email-compromise",
  "malware-execution",
  "dlp-incident",
  "unknown",
] as const;

export type InvestigationCaseType = (typeof INVESTIGATION_CASE_TYPES)[number];

export type InvestigationSeverity = "critical" | "high" | "medium" | "low" | "informational";

export type InvestigationCaseStatus =
  | "open"
  | "triaging"
  | "investigating"
  | "waiting-approval"
  | "resolved"
  | "closed"
  | "cancelled";

export type InvestigationSeedKind =
  | "email"
  | "url"
  | "user"
  | "ip"
  | "domain"
  | "resource"
  | "alert"
  | "file"
  | "custom";

export interface InvestigationTimeRange {
  readonly from: string;
  readonly to: string;
}

export interface InvestigationScope {
  readonly providers: readonly ProviderId[];
  readonly tenantIds?: readonly string[];
  readonly accountIds?: readonly string[];
  readonly subscriptionIds?: readonly string[];
  readonly zoneIds?: readonly string[];
  readonly resourceIds?: readonly string[];
  readonly timeRange?: InvestigationTimeRange;
}

export interface SwarmRunRef {
  readonly runId: string;
  readonly swarm: string;
  readonly status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  readonly startedAt?: string;
  readonly completedAt?: string;
}

export interface InvestigationSeed {
  readonly id: string;
  readonly caseId: string;
  readonly kind: InvestigationSeedKind;
  readonly value: string;
  readonly source?: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly observedAt: string;
  readonly createdAt: string;
}

export interface InvestigationCase {
  readonly id: string;
  readonly type: InvestigationCaseType;
  readonly severity: InvestigationSeverity;
  readonly status: InvestigationCaseStatus;
  readonly title: string;
  readonly description?: string;
  readonly ticketId?: string;
  readonly scope: InvestigationScope;
  readonly seedIds: readonly string[];
  readonly swarmRunRefs: readonly SwarmRunRef[];
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly closedAt?: string;
}
