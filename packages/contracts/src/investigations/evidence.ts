export type EvidenceSource =
  | "defender"
  | "purview"
  | "exchange"
  | "proofpoint"
  | "okta"
  | "cloudflare"
  | "crowdstrike"
  | "zscaler"
  | "azure"
  | "osint"
  | "internal-docs";

export type EvidenceSensitivity = "public" | "internal" | "confidential" | "restricted";

export type EvidenceConfidence = "low" | "medium" | "high" | "confirmed";

export type EvidenceEntityKind = "user" | "email" | "ip" | "domain" | "url" | "file" | "hash" | "resource" | "alert" | "custom";

export type ToolInvocationStatus = "queued" | "running" | "succeeded" | "failed" | "blocked";

export interface EvidenceEntity {
  readonly id: string;
  readonly evidenceId: string;
  readonly kind: EvidenceEntityKind;
  readonly value: string;
  readonly confidence: EvidenceConfidence;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface SourceQuery {
  readonly id: string;
  readonly caseId: string;
  readonly source: EvidenceSource;
  readonly query: string;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly actor: string;
  readonly resultCount?: number;
  readonly executedAt: string;
}

export interface ToolInvocation {
  readonly id: string;
  readonly caseId: string;
  readonly toolName: string;
  readonly toolCategory: EvidenceSource;
  readonly requestedBy: string;
  readonly status: ToolInvocationStatus;
  readonly inputSummary: string;
  readonly outputEvidenceIds: readonly string[];
  readonly error?: string;
  readonly startedAt: string;
  readonly completedAt?: string;
}

export interface EvidenceItem {
  readonly id: string;
  readonly caseId: string;
  readonly source: EvidenceSource;
  readonly sourceQueryId?: string;
  readonly toolInvocationId?: string;
  readonly agentId?: string;
  readonly type: string;
  readonly title: string;
  readonly content: Readonly<Record<string, unknown>>;
  readonly summary?: string;
  readonly sensitivity: EvidenceSensitivity;
  readonly confidence: EvidenceConfidence;
  readonly entityIds: readonly string[];
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly observedAt: string;
  readonly capturedAt: string;
}
