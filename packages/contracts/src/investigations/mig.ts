import type { EvidenceEntity } from "./evidence.js";

export type MigSensitivity = "public" | "internal" | "confidential" | "restricted";

export type MigExposureLevel = 0 | 1 | 2 | 3 | 4;

export type MigInstanceStatus = "starting" | "running" | "stopped" | "expired" | "failed";

export type MigRuntime = "control-plane" | "analyst-workstation";

export type MigExternalDataPolicy = "allow" | "limited" | "deny";

export type MigRawDataPolicy = "none" | "admin-only";

export type MigNetworkEgressPolicy = "allow-listed" | "deny-by-default";

export type MigSource =
  | "osint"
  | "dns"
  | "whois"
  | "urlscan"
  | "defender"
  | "proofpoint"
  | "okta"
  | "cloudflare"
  | "cloudflare-logpush"
  | "internal-docs"
  | "purview"
  | "sharepoint"
  | "local-evidence"
  | "local-duckdb"
  | "local-case-cache";

export type MigProfileId = "public-osint" | "standard-enterprise" | "enterprise-sensitive" | "local-only";

export interface MigProfile {
  readonly id: MigProfileId;
  readonly sensitivity: MigSensitivity;
  readonly runtime: MigRuntime;
  readonly sources: readonly MigSource[];
  readonly externalDataAllowed: MigExternalDataPolicy;
  readonly rawDataAllowed: MigRawDataPolicy;
  readonly piiRedaction: boolean;
  readonly requireReasonCode: boolean;
  readonly requireCaseBinding: boolean;
  readonly networkEgress: MigNetworkEgressPolicy;
  readonly defaultExposureLevel: MigExposureLevel;
  readonly maxExposureLevel: MigExposureLevel;
  readonly defaultMaxResults: number;
}

export interface MigToolManifestEntry {
  readonly name: string;
  readonly allowed: boolean;
  readonly source?: MigSource;
  readonly maxResults?: number;
  readonly exposureLevel?: MigExposureLevel;
  readonly reason?: string;
}

export interface MigToolManifest {
  readonly caseId: string;
  readonly migInstanceId: string;
  readonly profileId: MigProfileId;
  readonly tools: readonly MigToolManifestEntry[];
}

export interface MigInstance {
  readonly id: string;
  readonly caseId: string;
  readonly profileId: MigProfileId;
  readonly status: MigInstanceStatus;
  readonly sensitivity: MigSensitivity;
  readonly sources: readonly MigSource[];
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly stoppedAt?: string;
  readonly requestedBy?: string;
  readonly toolManifest: MigToolManifest;
}

export interface StartMigInstanceRequest {
  readonly caseId: string;
  readonly profileId: MigProfileId;
  readonly sources?: readonly MigSource[];
  readonly ttlSeconds?: number;
  readonly requestedBy?: string;
}

export interface MigToolCallRequest {
  readonly caseId: string;
  readonly migInstanceId: string;
  readonly tool: string;
  readonly query: Readonly<Record<string, unknown>>;
  readonly reason: string;
  readonly actorAgent: string;
  readonly requestedBy: string;
  readonly exposureLevel: MigExposureLevel;
}

export interface MigToolCallResponse {
  readonly evidenceIds: readonly string[];
  readonly summary: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly sensitivity: MigSensitivity;
  readonly exposureLevel: MigExposureLevel;
  readonly nextSuggestedTools: readonly string[];
  readonly trust: "trusted-internal" | "untrusted-hostile";
  readonly redactionsApplied: readonly string[];
}

export interface MigEvidenceRecord {
  readonly id: string;
  readonly caseId: string;
  readonly migInstanceId: string;
  readonly toolName: string;
  readonly source: string;
  readonly queryHash: string;
  readonly actorAgent: string;
  readonly requestedBy: string;
  readonly reason: string;
  readonly collectedAt: string;
  readonly sensitivity: MigSensitivity;
  readonly exposureLevel: MigExposureLevel;
  readonly rawRef?: string;
  readonly summary: string;
  readonly entities: readonly EvidenceEntity[];
}

export const DEFAULT_MIG_PROFILES: readonly MigProfile[] = [
  {
    id: "public-osint",
    sensitivity: "public",
    runtime: "control-plane",
    sources: ["osint", "dns", "whois", "urlscan"],
    externalDataAllowed: "allow",
    rawDataAllowed: "none",
    piiRedaction: true,
    requireReasonCode: false,
    requireCaseBinding: true,
    networkEgress: "allow-listed",
    defaultExposureLevel: 1,
    maxExposureLevel: 2,
    defaultMaxResults: 100,
  },
  {
    id: "standard-enterprise",
    sensitivity: "confidential",
    runtime: "control-plane",
    sources: ["defender", "proofpoint", "okta", "cloudflare", "internal-docs"],
    externalDataAllowed: "limited",
    rawDataAllowed: "none",
    piiRedaction: true,
    requireReasonCode: false,
    requireCaseBinding: true,
    networkEgress: "allow-listed",
    defaultExposureLevel: 1,
    maxExposureLevel: 2,
    defaultMaxResults: 100,
  },
  {
    id: "enterprise-sensitive",
    sensitivity: "restricted",
    runtime: "control-plane",
    sources: ["defender", "purview", "proofpoint", "okta", "cloudflare-logpush", "sharepoint", "local-evidence"],
    externalDataAllowed: "deny",
    rawDataAllowed: "admin-only",
    piiRedaction: true,
    requireReasonCode: true,
    requireCaseBinding: true,
    networkEgress: "allow-listed",
    defaultExposureLevel: 1,
    maxExposureLevel: 2,
    defaultMaxResults: 100,
  },
  {
    id: "local-only",
    sensitivity: "restricted",
    runtime: "analyst-workstation",
    sources: ["local-evidence", "local-duckdb", "local-case-cache"],
    externalDataAllowed: "deny",
    rawDataAllowed: "admin-only",
    piiRedaction: true,
    requireReasonCode: true,
    requireCaseBinding: true,
    networkEgress: "deny-by-default",
    defaultExposureLevel: 1,
    maxExposureLevel: 2,
    defaultMaxResults: 100,
  },
];
