import type { RemediationRecommendation, SecurityEvidenceEvent } from "./security.js";

export type CloudflarePostureCheckCategory = "dns" | "waf" | "access" | "gateway" | "logging";

export type CloudflarePostureSeverity = "Critical" | "High" | "Medium" | "Low" | "Informational" | "Unknown";

export type CloudflareEventKind = "waf" | "gateway" | "access" | "logpush";

export type CloudflareEventFilter = {
  kind?: CloudflareEventKind;
  accountId?: string | null;
  zoneId?: string | null;
  source?: string;
  eventType?: string;
  severity?: SecurityEvidenceEvent["severity"];
  resourceExternalId?: string;
  correlationId?: string;
  occurredAfter?: string;
  occurredBefore?: string;
  search?: string;
  limit?: number;
};

export type CloudflareWafEventFilter = CloudflareEventFilter & {
  kind?: "waf";
  ip?: string;
  ruleId?: string;
  action?: string;
};

export type CloudflareGatewayEventFilter = CloudflareEventFilter & {
  kind?: "gateway";
  ip?: string;
  domain?: string;
  userEmail?: string;
  action?: string;
};

export type CloudflareAccessEventFilter = CloudflareEventFilter & {
  kind?: "access";
  ip?: string;
  domain?: string;
  userEmail?: string;
  appId?: string;
  action?: string;
};

export type CloudflareLogpushEventFilter = CloudflareEventFilter & {
  kind?: "logpush";
  dataset?: string;
  field?: string;
};

export interface CloudflareEventBase extends SecurityEvidenceEvent {
  kind: CloudflareEventKind;
  accountId: string | null;
  zoneId: string | null;
}

export interface CloudflareWafEvent extends CloudflareEventBase {
  kind: "waf";
  action: string;
  ruleId: string | null;
  ruleName: string | null;
  clientIp: string | null;
  host: string | null;
  httpMethod: string | null;
  path: string | null;
  rayId: string | null;
  country: string | null;
}

export interface CloudflareGatewayEvent extends CloudflareEventBase {
  kind: "gateway";
  action: string;
  policyId: string | null;
  ruleId: string | null;
  userEmail: string | null;
  clientIp: string | null;
  domain: string | null;
  category: string | null;
  queryType: string | null;
}

export interface CloudflareAccessEvent extends CloudflareEventBase {
  kind: "access";
  action: string;
  appId: string | null;
  appName: string | null;
  userEmail: string | null;
  identityProviderId: string | null;
  clientIp: string | null;
  sessionId: string | null;
}

export interface CloudflareLogpushEvent extends CloudflareEventBase {
  kind: "logpush";
  dataset: string;
  record: Record<string, unknown>;
  logTimestamp: string | null;
}

export interface CloudflareAccount {
  id: string;
  name: string;
  status: string;
  type?: string;
  createdOn?: string;
  raw: Record<string, unknown>;
}

export interface CloudflareZone {
  id: string;
  accountId: string | null;
  name: string;
  status: string;
  paused: boolean;
  nameServers: string[];
  originalNameServers: string[];
  createdOn?: string;
  modifiedOn?: string;
  raw: Record<string, unknown>;
}

export interface CloudflareDnsRecord {
  id: string;
  zoneId: string;
  type: string;
  name: string;
  content: string;
  ttl: number;
  proxied: boolean | null;
  priority?: number | null;
  comment?: string | null;
  tags: string[];
  raw: Record<string, unknown>;
}

export interface CloudflareAccessApp {
  id: string;
  accountId: string | null;
  zoneId: string | null;
  name: string;
  domain: string;
  type: string;
  sessionDuration: string;
  allowedIdps: string[];
  raw: Record<string, unknown>;
}

export interface CloudflareWafRule {
  id: string;
  zoneId: string;
  name: string;
  description?: string;
  action: string;
  enabled: boolean;
  priority: number;
  filter?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export interface CloudflareLogpushJob {
  id: string;
  accountId: string | null;
  zoneId: string | null;
  name: string;
  dataset: string;
  destinationConf: string;
  enabled: boolean;
  frequency?: string;
  logpullOptions?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export interface CloudflarePostureSummary {
  provider: "cloudflare";
  accountId: string | null;
  zoneId: string | null;
  category: CloudflarePostureCheckCategory;
  totalChecks: number;
  passingChecks: number;
  failingChecks: number;
  findingCount: number;
  observedAt: string;
  raw: Record<string, unknown>;
}

export interface CloudflarePostureCheck {
  provider: "cloudflare";
  accountId: string | null;
  zoneId: string | null;
  category: CloudflarePostureCheckCategory;
  checkKey: string;
  title: string;
  description?: string;
  severity: CloudflarePostureSeverity;
  status: string;
  observedAt: string;
  raw: Record<string, unknown>;
}

export interface CloudflarePostureFinding {
  provider: "cloudflare";
  accountId: string | null;
  zoneId: string | null;
  category: CloudflarePostureCheckCategory;
  resourceExternalId: string;
  findingKey: string;
  title: string;
  severity: CloudflarePostureSeverity;
  status: string;
  evidence: SecurityEvidenceEvent[];
  remediation: RemediationRecommendation | null;
  observedAt: string;
  raw: Record<string, unknown>;
}
