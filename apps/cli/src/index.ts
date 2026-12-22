#!/usr/bin/env node
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { installAgentConfig, isAgentConfigTarget } from "@threat-hound/agent-core";
import {
  assessCloudflareDnsPosture,
  createCloudflareClient,
  createDefaultProviderRegistry,
  evaluateCloudflareAccessPosture,
  evaluateCloudflareGatewayPosture,
  evaluateCloudflareWafPosture,
  renderCloudflareEventsCsvReport,
  renderCloudflareEventsMarkdownReport,
  renderCloudflarePostureCsvReport,
  renderCloudflarePostureMarkdownReport,
  searchCloudflareGatewayEvents,
  searchCloudflareWafEvents,
} from "@threat-hound/core";
import { INVESTIGATION_CASE_TYPES } from "@threat-hound/contracts";
import type { CloudflareGatewayEventFilter, CloudflareWafEventFilter } from "@threat-hound/contracts";
import type {
  InvestigationCaseType,
  InvestigationSeedKind,
  MigInstance,
  MigProfile,
  MigSource,
  MigToolManifestEntry,
  ProviderDefinition,
  ProviderFinding,
  ProviderId,
  ProviderResource,
} from "@threat-hound/contracts";
import { getPool, PortalRegistryRepository } from "@threat-hound/data";
import { getDefaultMigClient, isMigProfileId, isMigSource, parseMigTtlSeconds } from "@threat-hound/mig-client";
import { commandsCatalogJson, getCommandHelp, renderCommandHelp, renderCommandsList, renderRootHelp } from "./help.js";
import { exportReport, isValidReportType } from "./report-export.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootPackage = JSON.parse(
  readFileSync(resolve(__dirname, "../../../package.json"), "utf-8")
);

export async function checkDatabaseStatus(): Promise<string> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return "not configured";
  }

  try {
    const { Client } = await import("pg");
    const client = new Client({
      connectionString: databaseUrl,
      connectionTimeoutMillis: 2000,
    });
    await client.connect();
    await client.query("SELECT 1");
    await client.end();
    return "connected";
  } catch {
    return "unavailable";
  }
}

export function formatStatus(
  version: string,
  providerCount: number,
  dbStatus: string,
  lastAudit: string
): string {
  return `threat-hound v${version}
providers: ${providerCount}
database: ${dbStatus}
last-audit: ${lastAudit}`;
}

type SourceConnection = {
  id: string;
  name: string;
  purpose: string;
  status: "ready" | "missing-config";
  requiredEnv: readonly string[];
  configuredEnv: readonly string[];
  nextStep: string;
};

function configuredEnv(names: readonly string[]): string[] {
  return names.filter((name) => typeof process.env[name] === "string" && process.env[name]!.trim().length > 0);
}

export function getSourceConnections(): SourceConnection[] {
  const definitions = [
    {
      id: "database",
      name: "PostgreSQL",
      purpose: "Case, evidence, portal, inventory, and report persistence.",
      requiredEnv: ["DATABASE_URL"],
      nextStep: "Set DATABASE_URL and run npm run migrate.",
    },
    {
      id: "cloudflare",
      name: "Cloudflare",
      purpose: "DNS, WAF, Gateway, Access posture, and security events.",
      requiredEnv: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
      nextStep: "Create a scoped Cloudflare API token and set CLOUDFLARE_ACCOUNT_ID.",
    },
    {
      id: "okta",
      name: "Okta",
      purpose: "Identity administration, group/application posture, and System Log investigation evidence.",
      requiredEnv: ["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_TOKEN"],
      nextStep: "Install okta-cli-client, set OKTA_CLIENT_ORGURL and a least-privilege OKTA_CLIENT_TOKEN, then validate with okta-cli-client group lists.",
    },
    {
      id: "fly",
      name: "Fly.io",
      purpose: "Edge compute/runtime target for API, workers, and future cockpit services.",
      requiredEnv: ["FLY_API_TOKEN", "FLY_ORG"],
      nextStep: "Create a Fly.io deploy token, set FLY_ORG, then add app definitions before deployment.",
    },
    {
      id: "synadia",
      name: "Synadia / NATS",
      purpose: "Backbone for source events, worker coordination, replay, and audit streams.",
      requiredEnv: ["SYNADIA_TOKEN", "NATS_URL"],
      nextStep: "Create Synadia credentials, set NATS_URL, then wire a NATS client package and stream subjects.",
    },
  ] as const;

  return definitions.map((definition) => {
    const present = configuredEnv(definition.requiredEnv);
    return {
      ...definition,
      status: present.length === definition.requiredEnv.length ? "ready" : "missing-config",
      configuredEnv: present,
    };
  });
}

export function formatSourceConnections(sources: readonly SourceConnection[]): string {
  const lines = ["SOURCES"];
  for (const source of sources) {
    const missing = source.requiredEnv.filter((name) => !source.configuredEnv.includes(name)).join(",") || "none";
    lines.push(`${source.id}\t${source.status}\tconfigured=${source.configuredEnv.join(",") || "none"}\tmissing=${missing}\t${source.nextStep}`);
  }
  return lines.join("\n");
}

function hasJsonFlag(args: string[]): boolean {
  return args.includes("--json");
}

function getFlagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function getFlagValues(args: readonly string[], flag: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === flag && args[i + 1]) {
      values.push(args[i + 1]);
      i += 1;
    }
  }
  return values;
}

function buildCloudflareSamplePostureFindings(observedAt: string): ProviderFinding[] {
  const zoneId = "zone-example";
  const zoneName = "example.com";
  const accountId = "acct-example";

  const dnsRecords: ProviderResource[] = [
    {
      provider: "cloudflare",
      externalId: "dns-spf",
      tenantId: null,
      accountId,
      subscriptionId: null,
      zoneId,
      resourceGroup: null,
      type: "cloudflare/dns-record",
      name: zoneName,
      region: null,
      tags: { recordType: "TXT", content: "v=spf1 include:_spf.example.net ~all" },
      raw: {
        type: "TXT",
        content: "v=spf1 include:_spf.example.net ~all",
        modified_on: "2026-01-01T00:00:00.000Z",
      },
    },
    {
      provider: "cloudflare",
      externalId: "dns-dkim",
      tenantId: null,
      accountId,
      subscriptionId: null,
      zoneId,
      resourceGroup: null,
      type: "cloudflare/dns-record",
      name: `selector1._domainkey.${zoneName}`,
      region: null,
      tags: { recordType: "CNAME", content: "selector1.mailhost.example" },
      raw: {
        type: "CNAME",
        content: "selector1.mailhost.example",
      },
    },
  ];

  const dnsFindings = assessCloudflareDnsPosture({
    zoneId,
    zoneName,
    accountId,
    records: dnsRecords,
    observedAt,
    staleRecordAgeDays: 30,
  });

  const wafFindings = evaluateCloudflareWafPosture({
    accountId,
    zoneId,
    zoneName,
    resourceExternalId: zoneId,
    wafEnabled: true,
    customRules: [],
    ruleSets: [{ id: "ruleset-1", version: "2026-01-01", latestVersion: "2026-05-01" }],
    defaultAction: "allow",
    observedAt,
  });

  const accessFindings = evaluateCloudflareAccessPosture({
    accountId,
    zoneId,
    resourceExternalId: zoneId,
    accessApps: [
      {
        id: "app-1",
        accountId,
        zoneId,
        name: "Admin",
        domain: "admin.example.com",
        type: "self_hosted",
        sessionDuration: "72h",
        allowedIdps: ["idp-1"],
        raw: {},
      },
    ],
    accessPolicies: [],
    observedAt,
  });

  const gatewayFindings = evaluateCloudflareGatewayPosture({
    accountId,
    zoneId,
    resourceExternalId: zoneId,
    gatewayPolicies: [{ id: "net-1", type: "network", enabled: true, action: "allow" }],
    observedAt,
  });

  return [...dnsFindings, ...wafFindings, ...accessFindings, ...gatewayFindings];
}

function getCapabilities(provider: ProviderDefinition): string[] {
  const caps: string[] = [];
  if (provider.supportsInventory) caps.push("inventory");
  if (provider.supportsEvents) caps.push("events");
  if (provider.supportsRemediation) caps.push("remediation");
  return caps;
}

type PortalRow = {
  key: string;
  title: string;
  provider: string;
  category: string;
  url_template: string;
};

type PortalListFilters = {
  key?: string;
  provider?: string;
  category?: string;
  search?: string;
  limit?: number;
};

type InvestigationCaseRow = {
  id: string;
  type: string;
  severity: string;
  status: string;
  title: string;
  description?: string | null;
  ticket_id?: string | null;
  scope?: unknown;
  swarm_run_refs?: unknown;
  metadata?: unknown;
  created_at?: string | Date;
  updated_at?: string | Date;
  closed_at?: string | Date | null;
};

type InvestigationSeedRow = {
  id: string;
  case_id: string;
  kind: string;
  value: string;
  source?: string | null;
  observed_at?: string | Date;
};

type EvidenceRow = {
  id: string;
  case_id: string;
  source: string;
  type: string;
  title: string;
  summary?: string | null;
  sensitivity: string;
  confidence: string;
};

type EvidenceEntityRow = {
  id: string;
  evidence_id: string;
  kind: string;
  value: string;
  confidence: string;
};

type ToolInvocationRow = {
  id: string;
  case_id: string;
  tool_name: string;
  tool_category: string;
  requested_by: string;
  status: string;
  input_summary: string;
  error?: string | null;
  started_at?: string | Date;
  completed_at?: string | Date | null;
};

type ActionProposalRow = {
  id: string;
  case_id: string;
  action_type: string;
  risk: string;
  requires_approval: boolean;
  execution_status: string;
  rationale: string;
};

const INVESTIGATION_PROVIDER_IDS: readonly ProviderId[] = ["azure", "cloudflare", "okta", "proofpoint"];

export function formatPortalsList(portals: readonly PortalRow[]): string {
  const lines: string[] = ["PORTALS"];
  for (const portal of portals) {
    lines.push(
      `${portal.key}\t${portal.title}\t${portal.provider}\t${portal.category}\t${portal.url_template}`
    );
  }
  return lines.join("\n");
}

export function formatInvestigationCases(cases: readonly InvestigationCaseRow[]): string {
  const lines: string[] = ["CASES"];
  for (const investigationCase of cases) {
    lines.push(
      `${investigationCase.id}\t${investigationCase.type}\t${investigationCase.severity}\t${investigationCase.status}\t${investigationCase.ticket_id ?? ""}\t${investigationCase.title}`,
    );
  }
  return lines.join("\n");
}

function formatCliValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

export function formatInvestigationCaseDetails(
  investigationCase: InvestigationCaseRow,
  seeds: readonly InvestigationSeedRow[],
  actions: readonly ActionProposalRow[] = [],
  evidence: readonly EvidenceRow[] = [],
  evidenceEntitiesByEvidenceId: ReadonlyMap<string, readonly EvidenceEntityRow[]> = new Map(),
  toolInvocations: readonly ToolInvocationRow[] = [],
): string {
  const lines: string[] = [
    `CASE ${investigationCase.id}`,
    `type: ${investigationCase.type}`,
    `severity: ${investigationCase.severity}`,
    `status: ${investigationCase.status}`,
    `ticket: ${investigationCase.ticket_id ?? ""}`,
    `title: ${investigationCase.title}`,
  ];

  if (investigationCase.description) {
    lines.push(`description: ${investigationCase.description}`);
  }
  if (investigationCase.created_at) {
    lines.push(`created: ${formatCliValue(investigationCase.created_at)}`);
  }
  if (investigationCase.updated_at) {
    lines.push(`updated: ${formatCliValue(investigationCase.updated_at)}`);
  }
  if (investigationCase.closed_at) {
    lines.push(`closed: ${formatCliValue(investigationCase.closed_at)}`);
  }
  if (investigationCase.scope !== undefined) {
    lines.push(`scope: ${formatCliValue(investigationCase.scope)}`);
  }
  if (investigationCase.swarm_run_refs !== undefined) {
    lines.push(`swarm-runs: ${formatCliValue(investigationCase.swarm_run_refs)}`);
  }
  if (investigationCase.metadata !== undefined) {
    lines.push(`metadata: ${formatCliValue(investigationCase.metadata)}`);
  }

  lines.push("SEEDS");
  for (const seed of seeds) {
    lines.push(`${seed.id}\t${seed.kind}\t${seed.value}\t${seed.source ?? ""}\t${formatCliValue(seed.observed_at)}`);
  }

  if (evidence.length > 0) {
    lines.push("EVIDENCE");
    for (const evidenceItem of evidence) {
      lines.push(`${evidenceItem.id}\t${evidenceItem.source}\t${evidenceItem.type}\t${evidenceItem.confidence}\t${evidenceItem.sensitivity}\t${evidenceItem.title}\t${evidenceItem.summary ?? ""}`);
      for (const entity of evidenceEntitiesByEvidenceId.get(evidenceItem.id) ?? []) {
        lines.push(`  entity\t${entity.kind}\t${entity.value}\t${entity.confidence}`);
      }
    }
  }

  if (toolInvocations.length > 0) {
    lines.push("TOOL INVOCATIONS");
    for (const invocation of toolInvocations) {
      lines.push(`${invocation.id}\t${invocation.tool_name}\t${invocation.tool_category}\t${invocation.status}\t${invocation.requested_by}\t${invocation.input_summary}\t${invocation.error ?? ""}`);
    }
  }

  if (actions.length > 0) {
    lines.push(formatActionProposals(actions));
  }

  return lines.join("\n");
}

export function investigationCaseDetailsJson(
  investigationCase: InvestigationCaseRow,
  seeds: readonly InvestigationSeedRow[],
  actions: readonly ActionProposalRow[] = [],
  evidence: readonly EvidenceRow[] = [],
  evidenceEntitiesByEvidenceId: ReadonlyMap<string, readonly EvidenceEntityRow[]> = new Map(),
  toolInvocations: readonly ToolInvocationRow[] = [],
): unknown {
  return {
    case: investigationCase,
    seeds,
    evidence: evidence.map((evidenceItem) => ({
      ...evidenceItem,
      entities: evidenceEntitiesByEvidenceId.get(evidenceItem.id) ?? [],
    })),
    toolInvocations,
    actions,
  };
}

export function formatActionProposals(actions: readonly ActionProposalRow[]): string {
  const lines: string[] = ["ACTIONS"];
  for (const action of actions) {
    lines.push(`${action.id}\t${action.case_id}\t${action.action_type}\t${action.risk}\t${action.execution_status}\t${action.requires_approval}\t${action.rationale}`);
  }
  return lines.join("\n");
}

export function formatMigProfiles(profiles: readonly MigProfile[]): string {
  const lines: string[] = ["MIG PROFILES"];
  for (const profile of profiles) {
    lines.push(`${profile.id}\t${profile.sensitivity}\t${profile.runtime}\t${profile.sources.join(",")}`);
  }
  return lines.join("\n");
}

export function formatMigStatus(instance: MigInstance): string {
  return [
    `MIG INSTANCE ${instance.id}`,
    `case: ${instance.caseId}`,
    `profile: ${instance.profileId}`,
    `status: ${instance.status}`,
    `sensitivity: ${instance.sensitivity}`,
    `sources: ${instance.sources.join(",")}`,
    `expires: ${instance.expiresAt}`,
  ].join("\n");
}

export function formatMigTools(tools: readonly MigToolManifestEntry[]): string {
  const lines: string[] = ["MIG TOOLS"];
  for (const tool of tools) {
    lines.push(`${tool.name}\t${tool.allowed}\t${tool.source ?? ""}\t${tool.exposureLevel ?? ""}\t${tool.maxResults ?? ""}\t${tool.reason ?? ""}`);
  }
  return lines.join("\n");
}

function isInvestigationCaseType(value: string | undefined): value is InvestigationCaseType {
  return INVESTIGATION_CASE_TYPES.some((caseType) => caseType === value);
}

function formatSupportedInvestigationCaseTypes(): string {
  return INVESTIGATION_CASE_TYPES.join(", ");
}

function isProviderId(value: string | undefined): value is ProviderId {
  return INVESTIGATION_PROVIDER_IDS.some((providerId) => providerId === value);
}

function parseMigSources(value: string | undefined): MigSource[] | null {
  if (!value) {
    return [];
  }
  const sources = value.split(",").map((source) => source.trim()).filter((source) => source.length > 0);
  const invalid = sources.find((source) => !isMigSource(source));
  if (invalid) {
    return null;
  }
  return Array.from(new Set(sources as MigSource[]));
}

function providerScopeToMigSources(providers: readonly ProviderId[]): readonly MigSource[] {
  const sources: MigSource[] = [];
  if (providers.includes("azure")) {
    sources.push("defender");
  }
  if (providers.includes("cloudflare")) {
    sources.push("cloudflare");
  }
  if (providers.includes("proofpoint")) {
    sources.push("proofpoint");
  }
  if (providers.includes("okta")) {
    sources.push("okta");
  }
  return Array.from(new Set(sources));
}

function validateMigSourceSelection(profileId: string, sources: readonly MigSource[]): string | undefined {
  const profile = getDefaultMigClient().listProfiles().find((candidate) => candidate.id === profileId);
  if (!profile) {
    return `Unknown MIG profile: ${profileId}`;
  }
  const disallowedSource = sources.find((source) => !profile.sources.includes(source));
  return disallowedSource ? `MIG source ${disallowedSource} is not allowed by profile ${profileId}.` : undefined;
}

function inferSeedKind(value: string): InvestigationSeedKind {
  if (/^https?:\/\//i.test(value)) {
    return "url";
  }
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) || value.includes("@")) {
    return "email";
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) {
    return "ip";
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)) {
    return "domain";
  }
  return "custom";
}

function sortPortals(portals: readonly PortalRow[]): PortalRow[] {
  return portals.slice().sort((a, b) => {
    return (
      a.provider.localeCompare(b.provider) ||
      a.category.localeCompare(b.category) ||
      a.key.localeCompare(b.key)
    );
  });
}

function getPortalRegistryErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.includes("DATABASE_URL is required")) {
    return "Portal registry unavailable: DATABASE_URL is not configured";
  }
  return "Portal registry unavailable: unable to access database";
}

async function getPortalEntryByKey(key: string): Promise<PortalRow | null> {
  const pool = getPool();
  return (await PortalRegistryRepository.getPortalEntryByKey(pool, key)) as PortalRow | null;
}

async function listPortalEntries(filters: PortalListFilters = {}): Promise<PortalRow[]> {
  const pool = getPool();
  return (await PortalRegistryRepository.listPortalEntries(pool, filters)) as PortalRow[];
}

async function searchPortalEntries(query: string): Promise<PortalRow[]> {
  const normalized = query.trim().toLowerCase();
  const [titleMatches, providerMatches, categoryMatches] = await Promise.all([
    listPortalEntries({ search: normalized }),
    listPortalEntries({ provider: normalized }),
    listPortalEntries({ category: normalized }),
  ]);

  const deduped = new Map<string, PortalRow>();
  for (const portal of [...titleMatches, ...providerMatches, ...categoryMatches]) {
    deduped.set(portal.key, portal);
  }

  return sortPortals(Array.from(deduped.values()));
}

export function formatProvidersList(providers: readonly ProviderDefinition[]): string {
  const lines: string[] = ["PROVIDERS"];
  for (const p of providers) {
    const caps = getCapabilities(p).join(",") || "none";
    lines.push(`${p.id}\t${p.displayName}\t${caps}`);
  }
  return lines.join("\n");
}

export function formatProvidersStatus(providers: readonly ProviderDefinition[]): string {
  const lines: string[] = ["PROVIDER STATUS"];
  for (const p of providers) {
    lines.push(`${p.id}\tavailable`);
  }
  return lines.join("\n");
}

export function providersListJson(providers: readonly ProviderDefinition[]): unknown {
  return {
    providers: providers.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      capabilities: getCapabilities(p),
      collectors: p.collectors.length,
      postureChecks: p.postureChecks.length,
      authProfiles: p.authProfiles.length,
    })),
  };
}

export function providersStatusJson(providers: readonly ProviderDefinition[]): unknown {
  return {
    providers: providers.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      status: "available",
    })),
  };
}

export async function run(args: string[] = process.argv.slice(2)): Promise<number> {
  const command = args[0];

  if (!command || command === "--help" || command === "-h") {
    console.log(renderRootHelp(rootPackage.version));
    return 0;
  }

  if (command === "help") {
    const helpTarget = args[1];
    if (!helpTarget) {
      console.log(renderRootHelp(rootPackage.version));
      return 0;
    }
    const help = getCommandHelp(helpTarget);
    if (!help) {
      console.error(`Unknown command: ${helpTarget}`);
      console.error("Usage: threat-hound help [command]");
      return 1;
    }
    console.log(renderCommandHelp(help));
    return 0;
  }

  if (args.includes("--help") || args.includes("-h")) {
    const help = getCommandHelp(command);
    if (help) {
      console.log(renderCommandHelp(help));
      return 0;
    }
  }

  if (command === "commands") {
    if (hasJsonFlag(args)) {
      console.log(JSON.stringify(commandsCatalogJson(), null, 2));
    } else {
      console.log(renderCommandsList());
    }
    return 0;
  }

  if (command === "status") {
    const dbStatus = await checkDatabaseStatus();
    const registry = createDefaultProviderRegistry();
    const providerCount = registry.listProviders().length;
    const statusText = formatStatus(
      rootPackage.version,
      providerCount,
      dbStatus,
      "unknown"
    );
    console.log(statusText);
    return 0;
  }

  if (command === "sources") {
    const sources = getSourceConnections();
    if (hasJsonFlag(args)) {
      console.log(JSON.stringify({ sources }, null, 2));
    } else {
      console.log(formatSourceConnections(sources));
    }
    return 0;
  }

  if (command === "providers") {
    const subcommand = args[1];
    const useJson = hasJsonFlag(args);

    if (subcommand === "list") {
      const registry = createDefaultProviderRegistry();
      const providers = registry.listProviders().slice().sort((a, b) =>
        a.id.localeCompare(b.id)
      );
      if (useJson) {
        console.log(JSON.stringify(providersListJson(providers), null, 2));
      } else {
        console.log(formatProvidersList(providers));
      }
      return 0;
    }

    if (subcommand === "status") {
      const registry = createDefaultProviderRegistry();
      const providers = registry.listProviders().slice().sort((a, b) =>
        a.id.localeCompare(b.id)
      );
      if (useJson) {
        console.log(JSON.stringify(providersStatusJson(providers), null, 2));
      } else {
        console.log(formatProvidersStatus(providers));
      }
      return 0;
    }

    console.error(`Unknown providers subcommand: ${subcommand || "(none)"}`);
    console.error("Usage: threat-hound providers <subcommand>");
    console.error("Subcommands:");
    console.error("  list    List all registered providers");
    console.error("  status  Show provider availability");
    return 1;
  }

  if (command === "open") {
    const portalKey = args[1];
    if (!portalKey) {
      console.error("Unknown portal key: (none)");
      console.error("Usage: threat-hound open <portal-key>");
      return 1;
    }

    try {
      const portal = await getPortalEntryByKey(portalKey);
      if (!portal) {
        console.error(`Unknown portal key: ${portalKey}`);
        console.error("Usage: threat-hound open <portal-key>");
        return 1;
      }

      console.log(portal.url_template);
      return 0;
    } catch (error) {
      console.error(getPortalRegistryErrorMessage(error));
      return 1;
    }
  }

  if (command === "portals") {
    const subcommand = args[1];

    if (subcommand === "list") {
      try {
        const portals = sortPortals(await listPortalEntries());
        console.log(formatPortalsList(portals));
        return 0;
      } catch (error) {
        console.error(getPortalRegistryErrorMessage(error));
        return 1;
      }
    }

    if (subcommand === "search") {
      const query = args[2];
      if (!query) {
        console.error("Missing search query: (none)");
        console.error("Usage: threat-hound portals search <query>");
        return 1;
      }

      try {
        const filtered = await searchPortalEntries(query);
        console.log(formatPortalsList(filtered));
        return 0;
      } catch (error) {
        console.error(getPortalRegistryErrorMessage(error));
        return 1;
      }
    }

    console.error(`Unknown portals subcommand: ${subcommand || "(none)"}`);
    console.error("Usage: threat-hound portals <subcommand>");
    console.error("Subcommands:");
    console.error("  list            List all portal registry entries");
    console.error("  search <query>  Search portal registry entries");
    return 1;
  }

  if (command === "report") {
    const subcommand = args[1];

    if (subcommand === "export") {
      const reportType = args[2];
      if (!reportType || !isValidReportType(reportType)) {
        console.error(`Unknown report type: ${reportType || "(none)"}`);
        console.error("Usage: threat-hound report export <type>");
        console.error("Types: inventory, security, remediation, risk, sre");
        return 1;
      }

      let format: "md" | "csv" = "md";
      let output: string | undefined;
      let provider: string | undefined;

      for (let i = 3; i < args.length; i++) {
        if (args[i] === "--format" && args[i + 1]) {
          const f = args[i + 1];
          if (f === "md" || f === "csv") {
            format = f;
          } else {
            console.error(`Unknown format: ${f}`);
            console.error("Supported formats: md, csv");
            return 1;
          }
          i++;
        } else if (args[i] === "--output" && args[i + 1]) {
          output = args[i + 1];
          i++;
        } else if (args[i] === "--provider" && args[i + 1]) {
          provider = args[i + 1];
          i++;
        }
      }

      const result = await exportReport({ type: reportType, format, output, provider });
      console.log(result);
      return 0;
    }

    console.error(`Unknown report subcommand: ${subcommand || "(none)"}`);
    console.error("Usage: threat-hound report <subcommand>");
    console.error("Subcommands:");
    console.error("  export    Export a report");
    return 1;
  }

  if (command === "agent") {
    const subcommand = args[1];

    if (subcommand === "install") {
      const target = getFlagValue(args, "--target");
      if (!isAgentConfigTarget(target)) {
        console.error(`Unknown agent target: ${target || "(none)"}`);
        console.error("Usage: threat-hound agent install --target <codex|claude|opencode|kimi>");
        return 1;
      }

      const repoRoot = getFlagValue(args, "--repo-root") ?? resolve(__dirname, "../../..");
      const generated = await installAgentConfig(repoRoot, target);
      console.log(`Agent config written to ${generated.path}`);
      return 0;
    }

    console.error(`Unknown agent subcommand: ${subcommand || "(none)"}`);
    console.error("Usage: threat-hound agent <subcommand>");
    console.error("Subcommands:");
    console.error("  install --target <codex|claude|opencode|kimi>  Generate agent config");
    return 1;
  }

  if (command === "mig") {
    const subcommand = args[1];
    const migClient = getDefaultMigClient();

    if (subcommand === "profiles" && args[2] === "list") {
      console.log(formatMigProfiles(migClient.listProfiles()));
      return 0;
    }

    if (subcommand === "start") {
      const caseId = getFlagValue(args, "--case");
      const profile = getFlagValue(args, "--profile");
      const ttl = getFlagValue(args, "--ttl");
      const sources = parseMigSources(getFlagValue(args, "--sources"));
      if (!caseId || !isMigProfileId(profile)) {
        console.error("Usage: threat-hound mig start --case <id> --profile <profile> [--sources <csv>] [--ttl <duration>]");
        return 1;
      }
      if (sources === null) {
        console.error("Unknown MIG source in --sources");
        return 1;
      }
      const ttlSeconds = ttl ? parseMigTtlSeconds(ttl) : undefined;
      if (ttl && ttlSeconds === null) {
        console.error(`Unknown MIG TTL: ${ttl}`);
        return 1;
      }
      let instance: MigInstance;
      try {
        instance = await migClient.startInstance({
          caseId,
          profileId: profile,
          sources: sources.length > 0 ? sources : undefined,
          ttlSeconds: ttlSeconds ?? undefined,
          requestedBy: process.env.USER ?? "unknown",
        });
      } catch (error) {
        console.error(error instanceof Error ? error.message : "MIG instance start failed");
        return 1;
      }
      console.log(`MIG instance started: ${instance.id}\ncase: ${instance.caseId}\nprofile: ${instance.profileId}`);
      return 0;
    }

    if (subcommand === "status") {
      const caseId = getFlagValue(args, "--case");
      if (!caseId) {
        console.error("Usage: threat-hound mig status --case <id>");
        return 1;
      }
      const instance = await migClient.getInstanceByCase(caseId);
      if (!instance) {
        console.error(`MIG instance not found for case: ${caseId}`);
        return 1;
      }
      console.log(formatMigStatus(instance));
      return 0;
    }

    if (subcommand === "tools") {
      const caseId = getFlagValue(args, "--case");
      if (!caseId) {
        console.error("Usage: threat-hound mig tools --case <id>");
        return 1;
      }
      const manifest = await migClient.getToolManifest(caseId);
      if (!manifest) {
        console.error(`MIG tool manifest not found for case: ${caseId}`);
        return 1;
      }
      console.log(formatMigTools(manifest.tools));
      return 0;
    }

    if (subcommand === "stop") {
      const caseId = getFlagValue(args, "--case");
      if (!caseId) {
        console.error("Usage: threat-hound mig stop --case <id>");
        return 1;
      }
      const stopped = await migClient.stopInstance(caseId);
      if (!stopped) {
        console.error(`MIG instance not stopped for case: ${caseId}`);
        return 1;
      }
      console.log(`MIG instance stopped for case: ${caseId}`);
      return 0;
    }

    console.error(`Unknown mig subcommand: ${subcommand || "(none)"}`);
    console.error("Usage: threat-hound mig <subcommand>");
    console.error("Subcommands:");
    console.error("  profiles list                                      List MIG profiles");
    console.error("  start --case <id> --profile <profile> [--sources <csv>] [--ttl <duration>]");
    console.error("  status --case <id>                                Show MIG instance status");
    console.error("  tools --case <id>                                 Show case-scoped MIG tools");
    console.error("  stop --case <id>                                  Stop a MIG instance");
    return 1;
  }

  if (command === "investigate") {
    const subcommand = args[1];

    if (subcommand === "start") {
      const type = getFlagValue(args, "--type");
      const seedValues = getFlagValues(args, "--seed");
      if (!isInvestigationCaseType(type)) {
        console.error(`Unknown investigation type: ${type || "(none)"}`);
        console.error(`Supported types: ${formatSupportedInvestigationCaseTypes()}`);
        console.error("Usage: threat-hound investigate start --type <type> --seed <value> [--ticket <id>] [--swarm <name>] [--mig <profile>]");
        return 1;
      }
      if (seedValues.length === 0) {
        console.error("Investigation start requires at least one --seed value");
        console.error("Usage: threat-hound investigate start --type <type> --seed <value> [--ticket <id>] [--swarm <name>] [--mig <profile>]");
        return 1;
      }

      const ticketId = getFlagValue(args, "--ticket");
      const swarm = getFlagValue(args, "--swarm");
      const provider = getFlagValue(args, "--provider");
      const migProfile = getFlagValue(args, "--mig");
      const migSources = parseMigSources(getFlagValue(args, "--mig-sources"));
      const migTtl = getFlagValue(args, "--mig-ttl");
      const selectedMigProfile = isMigProfileId(migProfile) ? migProfile : undefined;
      if (provider && !isProviderId(provider)) {
        console.error(`Unknown investigation provider: ${provider}`);
        console.error("Supported providers: azure, cloudflare, okta, proofpoint");
        return 1;
      }
      if (migProfile && !selectedMigProfile) {
        console.error(`Unknown MIG profile: ${migProfile}`);
        console.error("Use: threat-hound mig profiles list");
        return 1;
      }
      if (migSources === null) {
        console.error("Unknown MIG source in --mig-sources");
        return 1;
      }
      const migTtlSeconds = migTtl ? parseMigTtlSeconds(migTtl) : undefined;
      if (migTtl && migTtlSeconds === null) {
        console.error(`Unknown MIG TTL: ${migTtl}`);
        return 1;
      }
      const scopedProviders: ProviderId[] = isProviderId(provider) ? [provider] : [];
      const selectedMigSources = migSources.length > 0 ? migSources : providerScopeToMigSources(scopedProviders);
      if (selectedMigProfile) {
        const migValidationError = validateMigSourceSelection(selectedMigProfile, selectedMigSources);
        if (migValidationError) {
          console.error(migValidationError);
          return 1;
        }
      }

      const { InvestigationRepository } = await import("@threat-hound/data");
      const pool = getPool();
      const caseId = await InvestigationRepository.createInvestigationCase(pool, {
        type,
        title: `Investigation: ${type}`,
        ticketId,
        scope: { providers: scopedProviders },
        swarmRunRefs: swarm ? [{ runId: `${swarm}-pending`, swarm, status: "queued" }] : [],
      });

      for (const seedValue of seedValues) {
        await InvestigationRepository.createInvestigationSeed(pool, {
          caseId,
          kind: inferSeedKind(seedValue),
          value: seedValue,
        });
      }

      let migOutput = "";
      if (selectedMigProfile) {
        let instance: MigInstance;
        try {
          instance = await getDefaultMigClient().startInstance({
            caseId,
            profileId: selectedMigProfile,
            sources: selectedMigSources,
            ttlSeconds: migTtlSeconds ?? undefined,
            requestedBy: process.env.USER ?? "unknown",
          });
        } catch (error) {
          console.error(error instanceof Error ? error.message : "MIG instance start failed");
          return 1;
        }
        migOutput = `\nmig-instance: ${instance.id}\nmig-profile: ${instance.profileId}\nmig-sources: ${instance.sources.join(",")}`;
      }

      console.log(`Investigation case created: ${caseId}\ntype: ${type}\nticket: ${ticketId ?? ""}\nseeds: ${seedValues.length}${migOutput}`);
      return 0;
    }

    if (subcommand === "list") {
      const { InvestigationRepository } = await import("@threat-hound/data");
      const pool = getPool();
      const cases = (await InvestigationRepository.listInvestigationCases(pool, {
        ticketId: getFlagValue(args, "--ticket"),
      })) as InvestigationCaseRow[];
      console.log(formatInvestigationCases(cases));
      return 0;
    }

    if (subcommand === "show") {
      const ticketOrCaseId = args[2];
      if (!ticketOrCaseId) {
        console.error("Usage: threat-hound investigate show <ticket-or-case-id> [--json]");
        return 1;
      }

      const useJson = hasJsonFlag(args);
      const { InvestigationRepository, EvidenceRepository, ActionRepository } = await import("@threat-hound/data");
      const pool = getPool();
      const directCase = (await InvestigationRepository.getInvestigationCaseById(pool, ticketOrCaseId)) as InvestigationCaseRow | null;
      const cases = directCase
        ? [directCase]
        : ((await InvestigationRepository.listInvestigationCases(pool, { ticketId: ticketOrCaseId })) as InvestigationCaseRow[]);

      if (cases.length === 0) {
        console.error(`Investigation case not found: ${ticketOrCaseId}`);
        return 1;
      }

      const renderedCases: string[] = [];
      const jsonCases: unknown[] = [];
      for (const investigationCase of cases) {
        const seeds = (await InvestigationRepository.listInvestigationSeeds(pool, {
          caseId: investigationCase.id,
        })) as InvestigationSeedRow[];
        const actions = (await ActionRepository.listActionProposals(pool, {
          caseId: investigationCase.id,
        })) as ActionProposalRow[];
        const evidence = (await EvidenceRepository.listEvidenceItems(pool, {
          caseId: investigationCase.id,
        })) as EvidenceRow[];
        const evidenceEntitiesByEvidenceId = new Map<string, EvidenceEntityRow[]>();
        for (const evidenceItem of evidence) {
          evidenceEntitiesByEvidenceId.set(
            evidenceItem.id,
            (await EvidenceRepository.listEvidenceEntities(pool, evidenceItem.id)) as EvidenceEntityRow[],
          );
        }
        const toolInvocations = (await EvidenceRepository.listToolInvocations(pool, {
          caseId: investigationCase.id,
        })) as ToolInvocationRow[];
        if (useJson) {
          jsonCases.push(investigationCaseDetailsJson(investigationCase, seeds, actions, evidence, evidenceEntitiesByEvidenceId, toolInvocations));
        } else {
          renderedCases.push(formatInvestigationCaseDetails(investigationCase, seeds, actions, evidence, evidenceEntitiesByEvidenceId, toolInvocations));
        }
      }
      console.log(useJson ? JSON.stringify({ cases: jsonCases }, null, 2) : renderedCases.join("\n\n"));
      return 0;
    }

    if (subcommand === "actions") {
      const ticketOrCaseId = args[2];
      if (!ticketOrCaseId) {
        console.error("Usage: threat-hound investigate actions <ticket-or-case-id>");
        return 1;
      }
      const { InvestigationRepository, ActionRepository } = await import("@threat-hound/data");
      const pool = getPool();
      const cases = (await InvestigationRepository.listInvestigationCases(pool, { ticketId: ticketOrCaseId })) as InvestigationCaseRow[];
      const caseIds = cases.length > 0 ? cases.map((investigationCase) => investigationCase.id) : [ticketOrCaseId];
      const actions: ActionProposalRow[] = [];
      for (const caseId of caseIds) {
        actions.push(...((await ActionRepository.listActionProposals(pool, { caseId })) as ActionProposalRow[]));
      }
      console.log(formatActionProposals(actions));
      return 0;
    }

    if (subcommand === "approve-action") {
      const ticketOrCaseId = args[2];
      const actionId = args[3];
      if (!ticketOrCaseId || !actionId) {
        console.error("Usage: threat-hound investigate approve-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]");
        return 1;
      }
      const { InvestigationRepository, ActionRepository } = await import("@threat-hound/data");
      const pool = getPool();
      const decidedBy = getFlagValue(args, "--by") ?? process.env.USER ?? "unknown";
      const roles = getFlagValues(args, "--role");
      const pimRoles = getFlagValues(args, "--pim-role");
      const cases = (await InvestigationRepository.listInvestigationCases(pool, { ticketId: ticketOrCaseId })) as InvestigationCaseRow[];
      const caseIds = cases.length > 0 ? cases.map((investigationCase) => investigationCase.id) : [ticketOrCaseId];
      let approved = false;
      for (const caseId of caseIds) {
        approved = await ActionRepository.setActionProposalStatus(pool, actionId, caseId, "approved", decidedBy, roles, pimRoles);
        if (approved) break;
      }
      if (!approved) {
        console.error(`Action not approved: ${actionId}`);
        return 1;
      }
      console.log(`Action approved: ${actionId}`);
      return 0;
    }

    if (subcommand === "reject-action") {
      const ticketOrCaseId = args[2];
      const actionId = args[3];
      if (!ticketOrCaseId || !actionId) {
        console.error("Usage: threat-hound investigate reject-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]");
        return 1;
      }
      const { InvestigationRepository, ActionRepository } = await import("@threat-hound/data");
      const pool = getPool();
      const decidedBy = getFlagValue(args, "--by") ?? process.env.USER ?? "unknown";
      const roles = getFlagValues(args, "--role");
      const pimRoles = getFlagValues(args, "--pim-role");
      const cases = (await InvestigationRepository.listInvestigationCases(pool, { ticketId: ticketOrCaseId })) as InvestigationCaseRow[];
      const caseIds = cases.length > 0 ? cases.map((investigationCase) => investigationCase.id) : [ticketOrCaseId];
      let rejected = false;
      for (const caseId of caseIds) {
        rejected = await ActionRepository.setActionProposalStatus(pool, actionId, caseId, "rejected", decidedBy, roles, pimRoles);
        if (rejected) break;
      }
      if (!rejected) {
        console.error(`Action not rejected: ${actionId}`);
        return 1;
      }
      console.log(`Action rejected: ${actionId}`);
      return 0;
    }

    console.error(`Unknown investigate subcommand: ${subcommand || "(none)"}`);
    console.error("Usage: threat-hound investigate <subcommand>");
    console.error("Subcommands:");
    console.error("  start --type <type> --seed <value> [--ticket <id>] [--swarm <name>] [--mig <profile>]  Create a case");
    console.error("  list [--ticket <id>]                                                     List cases");
    console.error("  show <ticket-or-case-id> [--json]                                       Show case details");
    console.error("  actions <ticket-or-case-id>                                              List action proposals");
    console.error("  approve-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]  Approve an action");
    console.error("  reject-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]   Reject an action");
    return 1;
  }

  if (command === "cloudflare") {
    const group = args[1];
    const subcommand = args[2];

    if (group === "gateway" && subcommand === "search") {
      let format: "md" | "csv" = "md";
      let output: string | undefined;
      const filter: CloudflareGatewayEventFilter = { kind: "gateway" };
      let accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

      for (let i = 3; i < args.length; i++) {
        if (args[i] === "--format" && args[i + 1]) {
          const value = args[i + 1];
          if (value === "md" || value === "csv") {
            format = value;
          } else {
            console.error(`Unknown format: ${value}`);
            console.error("Supported formats: md, csv");
            return 1;
          }
          i++;
        } else if (args[i] === "--output" && args[i + 1]) {
          output = args[i + 1];
          i++;
        } else if (args[i] === "--account" && args[i + 1]) {
          accountId = args[i + 1];
          i++;
        } else if (args[i] === "--zone" && args[i + 1]) {
          filter.zoneId = args[i + 1];
          i++;
        } else if (args[i] === "--user" && args[i + 1]) {
          filter.userEmail = args[i + 1];
          i++;
        } else if (args[i] === "--domain" && args[i + 1]) {
          filter.domain = args[i + 1];
          i++;
        } else if (args[i] === "--ip" && args[i + 1]) {
          filter.ip = args[i + 1];
          i++;
        } else if (args[i] === "--action" && args[i + 1]) {
          filter.action = args[i + 1];
          i++;
        } else if (args[i] === "--occurred-after" && args[i + 1]) {
          filter.occurredAfter = args[i + 1];
          i++;
        } else if (args[i] === "--occurred-before" && args[i + 1]) {
          filter.occurredBefore = args[i + 1];
          i++;
        } else if (args[i] === "--limit" && args[i + 1]) {
          const parsedLimit = Number.parseInt(args[i + 1], 10);
          if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
            filter.limit = parsedLimit;
          }
          i++;
        }
      }

      if (typeof accountId !== "string" || accountId.trim().length === 0) {
        console.error("Cloudflare gateway search requires --account or CLOUDFLARE_ACCOUNT_ID");
        return 1;
      }

      const apiToken = process.env.CLOUDFLARE_API_TOKEN;
      if (typeof apiToken !== "string" || apiToken.trim().length === 0) {
        console.error("Cloudflare gateway search requires CLOUDFLARE_API_TOKEN");
        return 1;
      }

      const client = createCloudflareClient({ auth: { apiToken } });
      const events = await searchCloudflareGatewayEvents({
        client,
        accountId: accountId.trim(),
        filter,
      });
      const report =
        format === "csv"
          ? renderCloudflareEventsCsvReport(events)
          : renderCloudflareEventsMarkdownReport(events, {
              scopeLabel: "Cloudflare gateway events",
            });

      if (output) {
        writeFileSync(output, report, "utf-8");
        console.log(`Report written to ${output}`);
      } else {
        console.log(report);
      }

      return 0;
    }

    if (group === "waf" && subcommand === "events") {
      let format: "md" | "csv" = "md";
      let output: string | undefined;
      const filter: CloudflareWafEventFilter = { kind: "waf" };

      for (let i = 3; i < args.length; i++) {
        if (args[i] === "--format" && args[i + 1]) {
          const value = args[i + 1];
          if (value === "md" || value === "csv") {
            format = value;
          } else {
            console.error(`Unknown format: ${value}`);
            console.error("Supported formats: md, csv");
            return 1;
          }
          i++;
        } else if (args[i] === "--output" && args[i + 1]) {
          output = args[i + 1];
          i++;
        } else if (args[i] === "--zone" && args[i + 1]) {
          filter.zoneId = args[i + 1];
          i++;
        } else if (args[i] === "--ip" && args[i + 1]) {
          filter.ip = args[i + 1];
          i++;
        } else if (args[i] === "--rule-id" && args[i + 1]) {
          filter.ruleId = args[i + 1];
          i++;
        } else if (args[i] === "--action" && args[i + 1]) {
          filter.action = args[i + 1];
          i++;
        } else if (args[i] === "--occurred-after" && args[i + 1]) {
          filter.occurredAfter = args[i + 1];
          i++;
        } else if (args[i] === "--occurred-before" && args[i + 1]) {
          filter.occurredBefore = args[i + 1];
          i++;
        } else if (args[i] === "--limit" && args[i + 1]) {
          const parsedLimit = Number.parseInt(args[i + 1], 10);
          if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
            filter.limit = parsedLimit;
          }
          i++;
        }
      }

      if (typeof filter.zoneId !== "string" || filter.zoneId.trim().length === 0) {
        console.error("Cloudflare waf events requires --zone");
        return 1;
      }

      const apiToken = process.env.CLOUDFLARE_API_TOKEN;
      if (typeof apiToken !== "string" || apiToken.trim().length === 0) {
        console.error("Cloudflare waf events requires CLOUDFLARE_API_TOKEN");
        return 1;
      }

      const client = createCloudflareClient({ auth: { apiToken } });
      const events = await searchCloudflareWafEvents(client, filter, {
        limit: filter.limit,
      });
      const report =
        format === "csv"
          ? renderCloudflareEventsCsvReport(events)
          : renderCloudflareEventsMarkdownReport(events, {
              scopeLabel: "Cloudflare waf events",
            });

      if (output) {
        writeFileSync(output, report, "utf-8");
        console.log(`Report written to ${output}`);
      } else {
        console.log(report);
      }

      return 0;
    }

    if (group === "posture" && subcommand === "assess") {
      let format: "md" | "csv" = "md";
      let output: string | undefined;
      let observedAt: string | undefined;
      let generatedAt: string | undefined;
      let deterministic = false;

      for (let i = 3; i < args.length; i++) {
        if (args[i] === "--format" && args[i + 1]) {
          const f = args[i + 1];
          if (f === "md" || f === "csv") {
            format = f;
          } else {
            console.error(`Unknown format: ${f}`);
            console.error("Supported formats: md, csv");
            return 1;
          }
          i++;
        } else if (args[i] === "--output" && args[i + 1]) {
          output = args[i + 1];
          i++;
        } else if (args[i] === "--observed-at" && args[i + 1]) {
          observedAt = args[i + 1];
          i++;
        } else if (args[i] === "--generated-at" && args[i + 1]) {
          generatedAt = args[i + 1];
          i++;
        } else if (args[i] === "--deterministic") {
          deterministic = true;
        }
      }

      const deterministicTimestamp = "2026-01-01T00:00:00.000Z";
      const fixedObservedAt = deterministic ? deterministicTimestamp : observedAt ?? new Date().toISOString();
      const fixedGeneratedAt = deterministic ? deterministicTimestamp : generatedAt ?? new Date().toISOString();

      const findings = buildCloudflareSamplePostureFindings(fixedObservedAt);
      const content =
        format === "csv"
          ? renderCloudflarePostureCsvReport(findings, { generatedAt: fixedGeneratedAt })
          : renderCloudflarePostureMarkdownReport(findings, {
              generatedAt: fixedGeneratedAt,
              scopeLabel: "Cloudflare posture sample",
            });

      if (output) {
        writeFileSync(output, content, "utf-8");
        console.log(`Report written to ${output}`);
      } else {
        console.log(content);
      }

      return 0;
    }

    console.error(`Unknown cloudflare command: ${(group ?? "(none)").trim()} ${(subcommand ?? "").trim()}`.trim());
    console.error("Usage: threat-hound cloudflare posture assess [--format md|csv] [--output <file>] [--observed-at <iso>] [--generated-at <iso>] [--deterministic]");
    console.error("       threat-hound cloudflare gateway search [--account <id>] [--zone <id>] [--user <email>] [--domain <domain>] [--ip <ip>] [--action <action>] [--occurred-after <iso>] [--occurred-before <iso>] [--limit <n>] [--format md|csv] [--output <file>]");
    console.error("       threat-hound cloudflare waf events [--zone <id>] [--ip <ip>] [--rule-id <id>] [--action <action>] [--occurred-after <iso>] [--occurred-before <iso>] [--limit <n>] [--format md|csv] [--output <file>]");
    return 1;
  }

  console.error(`Unknown command: ${command || "(none)"}`);
  console.error("Usage: threat-hound <command>");
  console.error("Commands:");
  console.error("  commands  List operator command metadata");
  console.error("  status    Show system status");
  console.error("  sources   Show live-source connection readiness");
  console.error("  providers Manage providers");
  console.error("  open      Open a portal URL");
  console.error("  portals   Query portal registry entries");
  console.error("  report    Generate and export reports");
  console.error("  agent     Generate agent configs");
  console.error("  mig       Manage case-scoped Model Interface Gateway instances");
  console.error("  investigate Start and list investigation cases");
  console.error("  cloudflare Run Cloudflare posture assessment report");
  return 1;
}

export function isDirectCliEntrypoint(argvPath: string | undefined): boolean {
  if (!argvPath) {
    return false;
  }

  try {
    return realpathSync(argvPath) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isDirectCliEntrypoint(process.argv[1])) {
  run()
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
