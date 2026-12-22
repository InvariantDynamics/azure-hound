import { ResourceGraphClient } from "@azure/arm-resourcegraph";
import { createAzureCredential } from "@threat-hound/core";
import type { SecurityFinding, SecurityScore, SecuritySeverity } from "@threat-hound/contracts";

type ResourceGraphRow = Record<string, unknown>;

const ASSESSMENTS_QUERY = `
SecurityResources
| where type == 'microsoft.security/assessments'
| extend recommendationName=tostring(properties.displayName),
         recommendationState=tostring(properties.status.code),
         severity=tostring(properties.metadata.severity),
         description=tostring(properties.metadata.description),
         remediation=tostring(properties.metadata.remediationDescription),
         resourceDetails=todynamic(properties.resourceDetails)
| where recommendationState == 'Unhealthy'
| project findingId=id, subscriptionId, resourceId=tostring(resourceDetails.id), title=recommendationName, severity, status=recommendationState, description, recommendation=remediation
`;

const ALERTS_QUERY = `
SecurityResources
| where type =~ 'microsoft.security/locations/alerts'
| extend alertName=tostring(properties.AlertDisplayName),
         status=tostring(properties.Status),
         severity=tostring(properties.Severity),
         description=tostring(properties.Description),
         remediation=tostring(properties.RemediationSteps),
         compromisedEntity=tostring(properties.CompromisedEntity),
         timeGenerated=tostring(properties.TimeGenerated)
| where status == 'Active'
| project findingId=id, subscriptionId, resourceId=iff(compromisedEntity startswith '/subscriptions/', compromisedEntity, ''), title=alertName, severity, status, description, recommendation=remediation, compromisedEntity, timeGenerated
`;

const SECURE_SCORES_QUERY = `
SecurityResources
| where type == 'microsoft.security/securescores'
| extend currentScore=todouble(properties.score.current),
         maxScore=todouble(properties.score.max),
         percentage=todouble(properties.score.percentage)
| project subscriptionId, currentScore, maxScore, percentage
`;

const NSG_EXPOSURE_QUERY = `
Resources
| where type =~ 'microsoft.network/networksecuritygroups'
| mv-expand rule=properties.securityRules
| extend ruleName=tostring(rule.name),
         access=tostring(rule.properties.access),
         direction=tostring(rule.properties.direction),
         source=tostring(rule.properties.sourceAddressPrefix),
         sources=todynamic(rule.properties.sourceAddressPrefixes),
         destinationPort=tostring(rule.properties.destinationPortRange),
         destinationPorts=todynamic(rule.properties.destinationPortRanges),
         priority=toint(rule.properties.priority)
| where direction =~ 'Inbound' and access =~ 'Allow' and (source == '*' or source == '0.0.0.0/0' or source == 'Internet' or tostring(sources) has '0.0.0.0/0')
| project findingId=strcat(id, '/securityRules/', ruleName), subscriptionId, resourceId=id, name, resourceGroup, ruleName, destinationPort, destinationPorts, priority
`;

const PUBLIC_EXPOSURE_QUERY = `
Resources
| where type in~ ('microsoft.storage/storageaccounts','microsoft.keyvault/vaults','microsoft.sql/servers','microsoft.web/sites')
| extend publicNetworkAccess=tostring(properties.publicNetworkAccess),
         minimumTls=tostring(properties.minimumTlsVersion),
         httpsOnly=tobool(properties.httpsOnly),
         allowBlobPublicAccess=tobool(properties.allowBlobPublicAccess),
         siteTls=tostring(properties.siteConfig.minTlsVersion)
| project id, subscriptionId, type, name, resourceGroup, publicNetworkAccess, minimumTls, siteTls, httpsOnly, allowBlobPublicAccess
`;

export async function collectSecurityAudit(
  subscriptionId: string,
  observedAt: string,
): Promise<{ scores: SecurityScore[]; findings: SecurityFinding[] }> {
  const [scoreRows, assessmentRows, alertRows, nsgRows, exposureRows] = await Promise.all([
    queryResourceGraph(SECURE_SCORES_QUERY, subscriptionId),
    queryResourceGraph(ASSESSMENTS_QUERY, subscriptionId),
    queryResourceGraph(ALERTS_QUERY, subscriptionId),
    queryResourceGraph(NSG_EXPOSURE_QUERY, subscriptionId),
    queryResourceGraph(PUBLIC_EXPOSURE_QUERY, subscriptionId),
  ]);

  const scores = scoreRows.map((row) => ({
    subscriptionId: String(row.subscriptionId).toLowerCase(),
    source: "DefenderForCloud",
    currentScore: toNumber(row.currentScore),
    maxScore: toNumber(row.maxScore),
    percentage: row.percentage == null ? null : toNumber(row.percentage),
    observedAt,
  })) satisfies SecurityScore[];

  const findings = [
    ...assessmentRows.map((row) => mapAssessmentFinding(row, observedAt, subscriptionId)),
    ...alertRows.map((row) => mapAlertFinding(row, observedAt, subscriptionId)),
    ...nsgRows.map((row) => mapNsgExposureFinding(row, observedAt, subscriptionId)),
    ...exposureRows.flatMap((row) => mapExposureFindings(row, observedAt, subscriptionId)),
  ];

  return {
    scores,
    findings: dedupeFindings(findings),
  };
}

async function queryResourceGraph(query: string, subscriptionId: string): Promise<ResourceGraphRow[]> {
  const credential = createAzureCredential();
  const client = new ResourceGraphClient(credential);
  const rows: ResourceGraphRow[] = [];
  let skipToken: string | undefined;

  do {
    const response = (await client.resources({
      subscriptions: [subscriptionId],
      query,
      options: {
        top: 1000,
        skipToken,
      },
    })) as {
      data?: unknown[];
      skipToken?: string;
    };

    rows.push(...((response.data ?? []) as ResourceGraphRow[]));
    skipToken = response.skipToken;
  } while (skipToken);

  return rows;
}

function mapAssessmentFinding(
  row: ResourceGraphRow,
  observedAt: string,
  subscriptionId: string,
): SecurityFinding {
  const resourceId = armIdOrNull(row.resourceId);
  const parsed = resourceId ? parseArmId(resourceId) : null;

  return {
    id: String(row.findingId),
    subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
    resourceId,
    resourceGroup: parsed?.resourceGroup ?? null,
    resourceName: parsed?.resourceName ?? null,
    category: "Assessment",
    source: "DefenderForCloud",
    severity: normalizeSeverity(row.severity),
    status: String(row.status ?? "Unhealthy"),
    title: String(row.title ?? "Security assessment"),
    description: stringOrNull(row.description),
    recommendation: stringOrNull(row.recommendation),
    metadata: {},
    observedAt,
  };
}

function mapAlertFinding(
  row: ResourceGraphRow,
  observedAt: string,
  subscriptionId: string,
): SecurityFinding {
  const resourceId = armIdOrNull(row.resourceId);
  const parsed = resourceId ? parseArmId(resourceId) : null;

  return {
    id: String(row.findingId),
    subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
    resourceId,
    resourceGroup: parsed?.resourceGroup ?? null,
    resourceName: parsed?.resourceName ?? null,
    category: "Alert",
    source: "DefenderForCloud",
    severity: normalizeSeverity(row.severity),
    status: String(row.status ?? "Active"),
    title: String(row.title ?? "Security alert"),
    description: stringOrNull(row.description),
    recommendation: stringOrNull(row.recommendation),
    metadata: {
      compromisedEntity: stringOrNull(row.compromisedEntity),
      timeGenerated: stringOrNull(row.timeGenerated),
    },
    observedAt,
  };
}

function mapNsgExposureFinding(
  row: ResourceGraphRow,
  observedAt: string,
  subscriptionId: string,
): SecurityFinding {
  const resourceId = armIdOrNull(row.resourceId);
  const ports = extractPorts(row.destinationPort, row.destinationPorts);
  const parsed = resourceId ? parseArmId(resourceId) : null;

  return {
    id: String(row.findingId),
    subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
    resourceId,
    resourceGroup: stringOrNull(row.resourceGroup) ?? parsed?.resourceGroup ?? null,
    resourceName: stringOrNull(row.name) ?? parsed?.resourceName ?? null,
    category: "NetworkExposure",
    source: "ConfigAudit",
    severity: ports.some((port) => HIGH_RISK_PORTS.has(port)) ? "High" : "Medium",
    status: "Open",
    title: `NSG allows internet ingress${stringOrNull(row.ruleName) ? `: ${String(row.ruleName)}` : ""}`,
    description: `Inbound allow rule exposes ports ${ports.join(", ") || "unspecified"} to the internet.`,
    recommendation: "Restrict source ranges, use just-in-time access, or remove unused inbound rules.",
    metadata: {
      ruleName: stringOrNull(row.ruleName),
      ports,
      priority: row.priority == null ? null : Number(row.priority),
    },
    observedAt,
  };
}

function mapExposureFindings(
  row: ResourceGraphRow,
  observedAt: string,
  subscriptionId: string,
): SecurityFinding[] {
  const resourceId = armIdOrNull(row.id);
  if (!resourceId) {
    return [];
  }

  const parsed = parseArmId(resourceId);
  const type = String(row.type ?? "").toLowerCase();
  const publicNetworkAccess = String(row.publicNetworkAccess ?? "");
  const minimumTls = String(row.minimumTls ?? row.siteTls ?? "");
  const httpsOnly = toBoolean(row.httpsOnly);
  const allowBlobPublicAccess = toBoolean(row.allowBlobPublicAccess);
  const findings: SecurityFinding[] = [];

  if (publicNetworkAccess.toLowerCase() === "enabled") {
    findings.push({
      id: `${resourceId}:public-network`,
      subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
      resourceId,
      resourceGroup: stringOrNull(row.resourceGroup) ?? parsed?.resourceGroup ?? null,
      resourceName: stringOrNull(row.name) ?? parsed?.resourceName ?? null,
      category: "PublicAccess",
      source: "ConfigAudit",
      severity: publicNetworkSeverity(type),
      status: "Exposed",
      title: `Public network access enabled for ${String(row.name ?? parsed?.resourceName ?? "resource")}`,
      description: `${type} accepts public network traffic.`,
      recommendation: "Disable public network access or restrict access through private endpoints and firewall rules.",
      metadata: {
        type,
        publicNetworkAccess,
      },
      observedAt,
    });
  }

  if (type === "microsoft.storage/storageaccounts" && allowBlobPublicAccess) {
    findings.push({
      id: `${resourceId}:blob-public-access`,
      subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
      resourceId,
      resourceGroup: stringOrNull(row.resourceGroup) ?? parsed?.resourceGroup ?? null,
      resourceName: stringOrNull(row.name) ?? parsed?.resourceName ?? null,
      category: "PublicAccess",
      source: "ConfigAudit",
      severity: "High",
      status: "Exposed",
      title: `Storage account allows public blob access: ${String(row.name ?? parsed?.resourceName ?? "resource")}`,
      description: "Anonymous public access is enabled for blobs or containers on this storage account.",
      recommendation: "Disable blob public access unless it is intentionally serving public content.",
      metadata: {
        type,
        allowBlobPublicAccess,
      },
      observedAt,
    });
  }

  if (minimumTls && ["tls1_0", "tls1_1"].includes(minimumTls.toLowerCase())) {
    findings.push({
      id: `${resourceId}:legacy-tls`,
      subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
      resourceId,
      resourceGroup: stringOrNull(row.resourceGroup) ?? parsed?.resourceGroup ?? null,
      resourceName: stringOrNull(row.name) ?? parsed?.resourceName ?? null,
      category: "LegacyTls",
      source: "ConfigAudit",
      severity: "High",
      status: "WeakConfig",
      title: `Legacy TLS allowed on ${String(row.name ?? parsed?.resourceName ?? "resource")}`,
      description: `Minimum TLS version is set to ${minimumTls}.`,
      recommendation: "Raise the minimum TLS version to TLS1_2 or newer.",
      metadata: {
        type,
        minimumTls,
      },
      observedAt,
    });
  }

  if (type === "microsoft.web/sites" && httpsOnly === false) {
    findings.push({
      id: `${resourceId}:http-enabled`,
      subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
      resourceId,
      resourceGroup: stringOrNull(row.resourceGroup) ?? parsed?.resourceGroup ?? null,
      resourceName: stringOrNull(row.name) ?? parsed?.resourceName ?? null,
      category: "AppConfig",
      source: "ConfigAudit",
      severity: "High",
      status: "WeakConfig",
      title: `App Service allows plain HTTP: ${String(row.name ?? parsed?.resourceName ?? "resource")}`,
      description: "HTTPS-only enforcement is disabled.",
      recommendation: "Enable HTTPS-only and redirect all requests to TLS-protected endpoints.",
      metadata: {
        type,
        httpsOnly,
      },
      observedAt,
    });
  }

  return findings;
}

function publicNetworkSeverity(type: string): SecuritySeverity {
  if (type === "microsoft.keyvault/vaults" || type === "microsoft.sql/servers") {
    return "High";
  }

  if (type === "microsoft.storage/storageaccounts") {
    return "Medium";
  }

  return "Medium";
}

function normalizeSeverity(value: unknown): SecuritySeverity {
  const normalized = String(value ?? "Unknown").trim().toLowerCase();
  if (normalized === "critical") {
    return "Critical";
  }
  if (normalized === "high") {
    return "High";
  }
  if (normalized === "medium") {
    return "Medium";
  }
  if (normalized === "low") {
    return "Low";
  }
  if (normalized === "informational" || normalized === "info") {
    return "Informational";
  }
  return "Unknown";
}

function dedupeFindings(findings: SecurityFinding[]): SecurityFinding[] {
  const map = new Map<string, SecurityFinding>();
  for (const finding of findings) {
    map.set(finding.id, finding);
  }
  return [...map.values()];
}

function armIdOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const normalized = normalizeArmId(value);
  return normalized.startsWith("/subscriptions/") ? normalized : null;
}

function stringOrNull(value: unknown): string | null {
  if (value == null) {
    return null;
  }

  const stringValue = String(value).trim();
  return stringValue ? stringValue : null;
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function toBoolean(value: unknown): boolean | null {
  if (value == null || value === "") {
    return null;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).toLowerCase();
  if (normalized === "true" || normalized === "1") {
    return true;
  }

  if (normalized === "false" || normalized === "0") {
    return false;
  }

  return null;
}

function extractPorts(destinationPort: unknown, destinationPorts: unknown): string[] {
  const ports = new Set<string>();

  if (typeof destinationPort === "string" && destinationPort.trim()) {
    ports.add(destinationPort.trim());
  }

  if (Array.isArray(destinationPorts)) {
    for (const port of destinationPorts) {
      if (port != null && String(port).trim()) {
        ports.add(String(port).trim());
      }
    }
  } else if (typeof destinationPorts === "string" && destinationPorts.trim()) {
    try {
      const parsed = JSON.parse(destinationPorts);
      if (Array.isArray(parsed)) {
        for (const port of parsed) {
          if (port != null && String(port).trim()) {
            ports.add(String(port).trim());
          }
        }
      }
    } catch {
      ports.add(destinationPorts.trim());
    }
  }

  return [...ports];
}

const HIGH_RISK_PORTS = new Set([
  "21",
  "22",
  "23",
  "1433",
  "3306",
  "3389",
  "5432",
  "5985",
  "5986",
  "6379",
]);

type ArmResourceParts = {
  subscriptionId: string;
  resourceGroup?: string;
  providerNamespace?: string;
  resourceType?: string;
  resourceName?: string;
};

function normalizeArmId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return trimmed;
  }

  const prefixed = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return prefixed.replace(/\/+$/, "").toLowerCase();
}

function parseArmId(resourceId: string): ArmResourceParts | null {
  const normalized = normalizeArmId(resourceId);
  if (!normalized.startsWith("/subscriptions/")) {
    return null;
  }

  const segments = normalized.split("/").filter(Boolean);
  const subscriptionIndex = segments.findIndex((segment) => segment === "subscriptions");
  if (subscriptionIndex === -1 || !segments[subscriptionIndex + 1]) {
    return null;
  }

  const parts: ArmResourceParts = {
    subscriptionId: segments[subscriptionIndex + 1],
  };
  const resourceGroupIndex = segments.findIndex((segment) => segment === "resourcegroups");
  const providersIndex = segments.findIndex((segment) => segment === "providers");

  if (resourceGroupIndex !== -1 && segments[resourceGroupIndex + 1]) {
    parts.resourceGroup = segments[resourceGroupIndex + 1];
  }

  if (providersIndex !== -1 && segments[providersIndex + 1]) {
    parts.providerNamespace = segments[providersIndex + 1];
  }

  if (providersIndex !== -1 && segments.length > providersIndex + 3) {
    parts.resourceType = segments[providersIndex + 2];
    parts.resourceName = segments[providersIndex + 3];
  }

  return parts;
}
