import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type {
  MigExposureLevel,
  MigInstance,
  MigProfile,
  MigProfileId,
  MigSource,
  MigToolCallRequest,
  MigToolCallResponse,
  MigToolManifest,
  MigToolManifestEntry,
  StartMigInstanceRequest,
} from "@threat-hound/contracts";
import { DEFAULT_MIG_PROFILES } from "@threat-hound/contracts";

export interface MigClient {
  listProfiles(): readonly MigProfile[];
  startInstance(request: StartMigInstanceRequest): Promise<MigInstance>;
  getInstanceByCase(caseId: string): Promise<MigInstance | null>;
  getToolManifest(caseId: string): Promise<MigToolManifest | null>;
  stopInstance(caseId: string): Promise<boolean>;
  invokeTool(request: MigToolCallRequest): Promise<MigToolCallResponse>;
}

export interface InMemoryMigClientOptions {
  readonly now?: () => Date;
  readonly defaultTtlSeconds?: number;
  readonly storagePath?: string;
}

interface MigToolTemplate {
  readonly name: string;
  readonly source: MigSource;
  readonly maxResults: number;
  readonly exposureLevel: MigExposureLevel;
  readonly nextSuggestedTools: readonly string[];
  readonly trust: "trusted-internal" | "untrusted-hostile";
  readonly redactionsApplied: readonly string[];
}

const MIG_SOURCES: readonly MigSource[] = [
  "osint",
  "dns",
  "whois",
  "urlscan",
  "defender",
  "proofpoint",
  "okta",
  "cloudflare",
  "cloudflare-logpush",
  "internal-docs",
  "purview",
  "sharepoint",
  "local-evidence",
  "local-duckdb",
  "local-case-cache",
];

const TOOL_TEMPLATES: readonly MigToolTemplate[] = [
  {
    name: "mig.search_email_events",
    source: "defender",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.get_message_timeline", "mig.search_url_clicks"],
    trust: "trusted-internal",
    redactionsApplied: ["recipient-identities"],
  },
  {
    name: "mig.get_message_timeline",
    source: "defender",
    maxResults: 50,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.search_url_clicks"],
    trust: "trusted-internal",
    redactionsApplied: ["mailbox-identifiers"],
  },
  {
    name: "mig.search_url_clicks",
    source: "defender",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.lookup_user_activity"],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.lookup_user_activity",
    source: "defender",
    maxResults: 50,
    exposureLevel: 2,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.search_proofpoint_message_verdicts",
    source: "proofpoint",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.search_proofpoint_click_events", "mig.search_proofpoint_quarantine_state"],
    trust: "trusted-internal",
    redactionsApplied: ["recipient-identities"],
  },
  {
    name: "mig.search_proofpoint_click_events",
    source: "proofpoint",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.search_proofpoint_smart_search"],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.search_proofpoint_quarantine_state",
    source: "proofpoint",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["recipient-identities"],
  },
  {
    name: "mig.search_proofpoint_smart_search",
    source: "proofpoint",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["recipient-identities", "message-subjects"],
  },
  {
    name: "mig.search_okta_users",
    source: "okta",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.search_okta_groups", "mig.search_okta_system_log"],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.search_okta_groups",
    source: "okta",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.search_okta_applications"],
    trust: "trusted-internal",
    redactionsApplied: ["group-membership"],
  },
  {
    name: "mig.search_okta_applications",
    source: "okta",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.search_okta_system_log"],
    trust: "trusted-internal",
    redactionsApplied: ["application-assignments"],
  },
  {
    name: "mig.search_okta_system_log",
    source: "okta",
    maxResults: 100,
    exposureLevel: 2,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities", "ip-identifiers"],
  },
  {
    name: "mig.search_cloudflare_gateway_activity",
    source: "cloudflare",
    maxResults: 100,
    exposureLevel: 1,
    nextSuggestedTools: ["mig.search_cloudflare_gateway_logs", "mig.search_cloudflare_waf_events"],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.search_cloudflare_gateway_logs",
    source: "cloudflare",
    maxResults: 100,
    exposureLevel: 1,
    nextSuggestedTools: ["mig.search_cloudflare_security_analytics"],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.search_cloudflare_waf_events",
    source: "cloudflare",
    maxResults: 100,
    exposureLevel: 1,
    nextSuggestedTools: ["mig.search_cloudflare_security_analytics"],
    trust: "trusted-internal",
    redactionsApplied: ["ip-identifiers"],
  },
  {
    name: "mig.search_waf_events",
    source: "cloudflare-logpush",
    maxResults: 100,
    exposureLevel: 1,
    nextSuggestedTools: ["mig.search_cloudflare_security_analytics"],
    trust: "trusted-internal",
    redactionsApplied: ["ip-identifiers"],
  },
  {
    name: "mig.search_cloudflare_security_analytics",
    source: "cloudflare",
    maxResults: 100,
    exposureLevel: 1,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["ip-identifiers"],
  },
  {
    name: "mig.search_cloudflare_access_logs",
    source: "cloudflare",
    maxResults: 100,
    exposureLevel: 1,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["user-identities"],
  },
  {
    name: "mig.search_internal_playbooks",
    source: "internal-docs",
    maxResults: 10,
    exposureLevel: 1,
    nextSuggestedTools: ["mig.search_prior_cases"],
    trust: "trusted-internal",
    redactionsApplied: ["document-identifiers"],
  },
  {
    name: "mig.search_prior_cases",
    source: "local-case-cache",
    maxResults: 10,
    exposureLevel: 1,
    nextSuggestedTools: ["mig.get_evidence_by_id"],
    trust: "trusted-internal",
    redactionsApplied: ["case-participant-identities"],
  },
  {
    name: "mig.enrich_domain_private",
    source: "osint",
    maxResults: 50,
    exposureLevel: 1,
    nextSuggestedTools: [],
    trust: "untrusted-hostile",
    redactionsApplied: [],
  },
  {
    name: "mig.read_redacted_artifact",
    source: "local-evidence",
    maxResults: 10,
    exposureLevel: 2,
    nextSuggestedTools: ["mig.summarize_sensitive_document"],
    trust: "untrusted-hostile",
    redactionsApplied: ["pii", "secrets"],
  },
  {
    name: "mig.summarize_sensitive_document",
    source: "local-evidence",
    maxResults: 10,
    exposureLevel: 2,
    nextSuggestedTools: [],
    trust: "untrusted-hostile",
    redactionsApplied: ["pii", "secrets"],
  },
  {
    name: "mig.get_evidence_by_id",
    source: "local-case-cache",
    maxResults: 25,
    exposureLevel: 2,
    nextSuggestedTools: [],
    trust: "trusted-internal",
    redactionsApplied: ["raw-artifacts"],
  },
];

const SOURCE_TOOLS: Record<MigSource, readonly string[]> = {
  osint: ["mig.enrich_domain_private"],
  dns: ["mig.enrich_domain_private"],
  whois: ["mig.enrich_domain_private"],
  urlscan: ["mig.enrich_domain_private"],
  defender: ["mig.search_email_events", "mig.get_message_timeline", "mig.search_url_clicks", "mig.lookup_user_activity"],
  proofpoint: [
    "mig.search_proofpoint_message_verdicts",
    "mig.search_proofpoint_click_events",
    "mig.search_proofpoint_quarantine_state",
    "mig.search_proofpoint_smart_search",
  ],
  okta: ["mig.search_okta_users", "mig.search_okta_groups", "mig.search_okta_applications", "mig.search_okta_system_log"],
  cloudflare: [
    "mig.search_cloudflare_gateway_activity",
    "mig.search_cloudflare_gateway_logs",
    "mig.search_cloudflare_waf_events",
    "mig.search_cloudflare_security_analytics",
    "mig.search_cloudflare_access_logs",
  ],
  "cloudflare-logpush": ["mig.search_waf_events", "mig.search_cloudflare_security_analytics"],
  "internal-docs": ["mig.search_internal_playbooks"],
  purview: ["mig.search_email_events", "mig.get_message_timeline"],
  sharepoint: ["mig.search_internal_playbooks", "mig.summarize_sensitive_document"],
  "local-evidence": ["mig.read_redacted_artifact", "mig.summarize_sensitive_document"],
  "local-duckdb": ["mig.search_prior_cases", "mig.get_evidence_by_id"],
  "local-case-cache": ["mig.search_prior_cases", "mig.get_evidence_by_id"],
};

const TOOL_BY_NAME = new Map(TOOL_TEMPLATES.map((tool) => [tool.name, tool]));
const PROFILE_IDS = new Set(DEFAULT_MIG_PROFILES.map((profile) => profile.id));
const SOURCE_IDS = new Set(MIG_SOURCES);

export function isMigProfileId(value: string | undefined): value is MigProfileId {
  return typeof value === "string" && PROFILE_IDS.has(value as MigProfileId);
}

export function isMigSource(value: string | undefined): value is MigSource {
  return typeof value === "string" && SOURCE_IDS.has(value as MigSource);
}

export function parseMigTtlSeconds(value: string): number | null {
  const match = /^(\d+)(s|m|h|d)$/i.exec(value.trim());
  if (!match) {
    return null;
  }
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multiplier = unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86_400;
  return amount * multiplier;
}

function sanitizeCaseId(caseId: string): string {
  return caseId.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "case";
}

function uniqueSources(sources: readonly MigSource[]): readonly MigSource[] {
  return Array.from(new Set(sources));
}

function clampExposure(profile: MigProfile, template: MigToolTemplate): MigExposureLevel {
  return Math.min(profile.maxExposureLevel, template.exposureLevel) as MigExposureLevel;
}

function buildToolManifest(caseId: string, migInstanceId: string, profile: MigProfile, sources: readonly MigSource[]): MigToolManifest {
  const names = new Set<string>();
  for (const source of sources) {
    for (const tool of SOURCE_TOOLS[source]) {
      names.add(tool);
    }
  }

  const tools: MigToolManifestEntry[] = [];
  for (const name of names) {
    const template = TOOL_BY_NAME.get(name);
    if (template) {
      tools.push({
        name,
        allowed: true,
        source: template.source,
        maxResults: Math.min(profile.defaultMaxResults, template.maxResults),
        exposureLevel: clampExposure(profile, template),
      });
    }
  }
  tools.sort((a, b) => a.name.localeCompare(b.name));

  tools.push({
    name: "mig.read_raw_email_body",
    allowed: false,
    reason: "Raw body access requires human approval",
  });
  tools.push({
    name: "mig.okta_admin_mutation",
    allowed: false,
    reason: "Okta admin mutations require explicit human approval outside the default MIG manifest",
  });

  return { caseId, migInstanceId, profileId: profile.id, tools };
}

function deriveCounts(toolName: string, maxResults: number): Readonly<Record<string, number>> {
  const bounded = Math.min(maxResults, 100);
  if (toolName.includes("email") || toolName.includes("proofpoint")) {
    return { delivered: Math.floor(bounded * 0.7), quarantined: bounded - Math.floor(bounded * 0.7) };
  }
  if (toolName.includes("waf")) {
    return { blocked: Math.floor(bounded * 0.6), challenged: bounded - Math.floor(bounded * 0.6) };
  }
  if (toolName.includes("gateway")) {
    return { allowed: Math.floor(bounded * 0.8), blocked: bounded - Math.floor(bounded * 0.8) };
  }
  return { matches: bounded };
}

class InMemoryMigClient implements MigClient {
  private readonly instancesByCase = new Map<string, MigInstance>();
  private readonly now: () => Date;
  private readonly defaultTtlSeconds: number;
  private readonly storagePath?: string;
  private evidenceCounter = 0;

  constructor(options: InMemoryMigClientOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.defaultTtlSeconds = options.defaultTtlSeconds ?? 14_400;
    this.storagePath = options.storagePath;
    this.loadState();
  }

  private loadState(): void {
    if (!this.storagePath || !existsSync(this.storagePath)) {
      return;
    }
    const parsed = JSON.parse(readFileSync(this.storagePath, "utf-8")) as {
      readonly evidenceCounter?: number;
      readonly instances?: readonly MigInstance[];
    };
    this.evidenceCounter = parsed.evidenceCounter ?? 0;
    for (const instance of parsed.instances ?? []) {
      this.instancesByCase.set(instance.caseId, instance);
    }
  }

  private saveState(): void {
    if (!this.storagePath) {
      return;
    }
    mkdirSync(dirname(this.storagePath), { recursive: true });
    writeFileSync(
      this.storagePath,
      JSON.stringify({ evidenceCounter: this.evidenceCounter, instances: Array.from(this.instancesByCase.values()) }, null, 2),
      "utf-8",
    );
  }

  listProfiles(): readonly MigProfile[] {
    return DEFAULT_MIG_PROFILES;
  }

  async startInstance(request: StartMigInstanceRequest): Promise<MigInstance> {
    const profile = DEFAULT_MIG_PROFILES.find((candidate) => candidate.id === request.profileId);
    if (!profile) {
      throw new Error(`Unknown MIG profile: ${request.profileId}`);
    }

    const createdAt = this.now();
    const ttlSeconds = request.ttlSeconds ?? this.defaultTtlSeconds;
    const expiresAt = new Date(createdAt.getTime() + ttlSeconds * 1000);
    const sources = uniqueSources(request.sources && request.sources.length > 0 ? request.sources : profile.sources);
    const disallowedSource = sources.find((source) => !profile.sources.includes(source));
    if (disallowedSource) {
      throw new Error(`MIG source ${disallowedSource} is not allowed by profile ${profile.id}.`);
    }
    const id = `mig-${sanitizeCaseId(request.caseId)}-${createdAt.getTime().toString(36)}`;
    const toolManifest = buildToolManifest(request.caseId, id, profile, sources);
    const instance: MigInstance = {
      id,
      caseId: request.caseId,
      profileId: profile.id,
      status: "running",
      sensitivity: profile.sensitivity,
      sources,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      requestedBy: request.requestedBy,
      toolManifest,
    };
    this.instancesByCase.set(request.caseId, instance);
    this.saveState();
    return instance;
  }

  async getInstanceByCase(caseId: string): Promise<MigInstance | null> {
    const instance = this.instancesByCase.get(caseId);
    if (!instance) {
      return null;
    }
    if (instance.status === "running" && Date.parse(instance.expiresAt) <= this.now().getTime()) {
      const expired: MigInstance = { ...instance, status: "expired" };
      this.instancesByCase.set(caseId, expired);
      this.saveState();
      return expired;
    }
    return instance;
  }

  async getToolManifest(caseId: string): Promise<MigToolManifest | null> {
    const instance = await this.getInstanceByCase(caseId);
    return instance?.toolManifest ?? null;
  }

  async stopInstance(caseId: string): Promise<boolean> {
    const instance = await this.getInstanceByCase(caseId);
    if (!instance || instance.status !== "running") {
      return false;
    }
    this.instancesByCase.set(caseId, { ...instance, status: "stopped", stoppedAt: this.now().toISOString() });
    this.saveState();
    return true;
  }

  async invokeTool(request: MigToolCallRequest): Promise<MigToolCallResponse> {
    const instance = await this.getInstanceByCase(request.caseId);
    if (!instance) {
      throw new Error(`No MIG instance for case: ${request.caseId}`);
    }
    if (instance.id !== request.migInstanceId) {
      throw new Error(`MIG instance mismatch for case: ${request.caseId}`);
    }
    if (instance.status !== "running") {
      throw new Error(`MIG instance is not running: ${instance.status}`);
    }

    const profile = DEFAULT_MIG_PROFILES.find((candidate) => candidate.id === instance.profileId);
    if (!profile) {
      throw new Error(`Unknown MIG profile: ${instance.profileId}`);
    }
    if (profile.requireReasonCode && request.reason.trim().length === 0) {
      throw new Error("MIG tool call requires a reason code.");
    }

    const tool = instance.toolManifest.tools.find((entry) => entry.name === request.tool);
    if (!tool) {
      throw new Error(`MIG tool is not in the case manifest: ${request.tool}`);
    }
    if (!tool.allowed) {
      throw new Error(tool.reason ?? `MIG tool is not allowed: ${request.tool}`);
    }
    if (tool.exposureLevel !== undefined && request.exposureLevel > tool.exposureLevel) {
      throw new Error(`Requested exposure level ${request.exposureLevel} exceeds allowed level ${tool.exposureLevel}.`);
    }

    const maxResults = typeof request.query.maxResults === "number" ? request.query.maxResults : tool.maxResults ?? profile.defaultMaxResults;
    if (tool.maxResults !== undefined && maxResults > tool.maxResults) {
      throw new Error(`Requested maxResults ${maxResults} exceeds allowed limit ${tool.maxResults}.`);
    }

    const template = TOOL_BY_NAME.get(tool.name);
    const evidenceId = `E-${String(++this.evidenceCounter).padStart(3, "0")}`;
    this.saveState();
    const counts = deriveCounts(tool.name, maxResults);
    return {
      evidenceIds: [evidenceId],
      summary: `Bounded MIG query completed for ${tool.name}. Results were redacted and written as evidence ${evidenceId}.`,
      counts,
      sensitivity: instance.sensitivity,
      exposureLevel: request.exposureLevel,
      nextSuggestedTools: template?.nextSuggestedTools ?? [],
      trust: template?.trust ?? "trusted-internal",
      redactionsApplied: template?.redactionsApplied ?? [],
    };
  }
}

let defaultMigClient: MigClient | null = null;
const DEFAULT_MIG_STATE_PATH = join(tmpdir(), "threat-hound", "mig-state.json");

export function createInMemoryMigClient(options: InMemoryMigClientOptions = {}): MigClient {
  return new InMemoryMigClient(options);
}

export function getDefaultMigClient(): MigClient {
  defaultMigClient ??= createInMemoryMigClient({ storagePath: process.env.THREAT_HOUND_MIG_STATE ?? DEFAULT_MIG_STATE_PATH });
  return defaultMigClient;
}

export function resetDefaultMigClientForTests(): void {
  const path = process.env.THREAT_HOUND_MIG_STATE ?? DEFAULT_MIG_STATE_PATH;
  if (existsSync(path)) {
    unlinkSync(path);
  }
  defaultMigClient = null;
}
