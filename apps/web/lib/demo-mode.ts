import {
  DEMO_CATALOG,
  DEMO_REMEDIATION,
  DEMO_RUNS,
  DEMO_SECURITY,
  DEMO_SRE,
} from "./demo-data";
import type { RiskAssessmentData } from "./risk-assessment";

type CatalogParams = {
  subscriptionId?: string;
  resourceGroup?: string;
  location?: string;
  type?: string;
  tagKey?: string;
  search?: string;
  page?: string;
  groupPage?: string;
};

type SecurityParams = {
  subscriptionId?: string;
  severity?: string;
  category?: string;
  search?: string;
};

type DemoResource = (typeof DEMO_CATALOG.resources.items)[number];
type DemoResourceGroup = (typeof DEMO_CATALOG.resourceGroups.items)[number];
type DemoSecurityFinding = (typeof DEMO_SECURITY.securityFindings.items)[number];
type DemoSubscriptionSummary = (typeof DEMO_SECURITY.securityOverview.subscriptions)[number];
type DemoRemediationItem = (typeof DEMO_REMEDIATION.securityRemediations.items)[number];

function normalize(value?: string | null): string {
  return value?.trim().toLowerCase() ?? "";
}

function hasValue(value?: string | null): value is string {
  return Boolean(value?.trim());
}

function parsePage(value: string | undefined, fallback: number): number {
  return Math.max(Number(value ?? String(fallback)) || fallback, 1);
}

function paginate<T>(items: T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

function severityRank(severity: string): number {
  switch (normalize(severity)) {
    case "critical":
      return 5;
    case "high":
      return 4;
    case "medium":
      return 3;
    case "low":
      return 2;
    case "informational":
      return 1;
    default:
      return 0;
  }
}

function matchSearch(haystacks: Array<string | undefined | null>, search?: string): boolean {
  if (!hasValue(search)) return true;
  const needle = normalize(search);

  return haystacks.some((value) => normalize(value).includes(needle));
}

function sortResources(items: DemoResource[]): DemoResource[] {
  return [...items].sort((left, right) =>
    left.subscriptionId.localeCompare(right.subscriptionId)
    || (left.resourceGroup ?? "").localeCompare(right.resourceGroup ?? "")
    || left.name.localeCompare(right.name)
    || left.type.localeCompare(right.type),
  );
}

function sortSecurityFindings(items: DemoSecurityFinding[]): DemoSecurityFinding[] {
  return [...items].sort((left, right) =>
    severityRank(right.severity) - severityRank(left.severity)
    || right.observedAt.localeCompare(left.observedAt)
    || left.title.localeCompare(right.title),
  );
}

function sortRemediationItems(items: DemoRemediationItem[]): DemoRemediationItem[] {
  return [...items].sort((left, right) =>
    severityRank(right.priority) - severityRank(left.priority)
    || severityRank(right.severity) - severityRank(left.severity)
    || left.title.localeCompare(right.title),
  );
}

function matchesCatalogResource(resource: DemoResource, filters: CatalogParams): boolean {
  const typeFilter = normalize(filters.type);
  const resourceType = normalize(resource.type);
  const shortType = normalize(resource.type.split("/").pop());

  return (
    (!hasValue(filters.subscriptionId) || normalize(resource.subscriptionId) === normalize(filters.subscriptionId))
    && (!hasValue(filters.resourceGroup) || normalize(resource.resourceGroup) === normalize(filters.resourceGroup))
    && (!hasValue(filters.location) || normalize(resource.location) === normalize(filters.location))
    && (!hasValue(filters.type) || resourceType === typeFilter || shortType === typeFilter)
    && (!hasValue(filters.tagKey)
      || resource.tags.some((tag) => normalize(tag.key) === normalize(filters.tagKey)))
    && matchSearch(
      [
        resource.id,
        resource.name,
        resource.type,
        resource.location,
        resource.subscriptionId,
        resource.resourceGroup,
        resource.tags.map((tag) => `${tag.key}:${tag.value}`).join(" "),
      ],
      filters.search,
    )
  );
}

function buildDemoResourceGroups(resources: DemoResource[]): DemoResourceGroup[] {
  const groups = new Map<string, DemoResourceGroup>();

  for (const resource of resources) {
    const resourceGroup = resource.resourceGroup ?? "ungrouped";
    const key = `${resource.subscriptionId}:${resourceGroup}`;
    const existing = groups.get(key);

    if (existing) {
      existing.resourceCount += 1;
      continue;
    }

    groups.set(key, {
      subscriptionId: resource.subscriptionId,
      resourceGroup,
      location: resource.location,
      resourceCount: 1,
    });
  }

  return [...groups.values()].sort((left, right) =>
    right.resourceCount - left.resourceCount
    || left.subscriptionId.localeCompare(right.subscriptionId)
    || left.resourceGroup.localeCompare(right.resourceGroup),
  );
}

function buildDemoSubscriptionSummaries(
  findings: DemoSecurityFinding[],
): DemoSubscriptionSummary[] {
  const summaryLookup = new Map(
    DEMO_SECURITY.securityOverview.subscriptions.map((subscription) => [
      subscription.subscriptionId,
      subscription,
    ]),
  );
  const counts = new Map<string, { findingCount: number; highOrCriticalCount: number }>();

  for (const finding of findings) {
    const current = counts.get(finding.subscriptionId) ?? {
      findingCount: 0,
      highOrCriticalCount: 0,
    };
    current.findingCount += 1;
    if (["critical", "high"].includes(normalize(finding.severity))) {
      current.highOrCriticalCount += 1;
    }
    counts.set(finding.subscriptionId, current);
  }

  return DEMO_SECURITY.securityOverview.subscriptions
    .filter((subscription) => counts.has(subscription.subscriptionId))
    .map((subscription) => {
      const count = counts.get(subscription.subscriptionId)!;
      return {
        ...subscription,
        findingCount: count.findingCount,
        highOrCriticalCount: count.highOrCriticalCount,
      };
    })
    .sort((left, right) =>
      right.findingCount - left.findingCount
      || left.subscriptionId.localeCompare(right.subscriptionId),
    );
}

function matchesSecurityFinding(finding: DemoSecurityFinding, filters: SecurityParams): boolean {
  return (
    (!hasValue(filters.subscriptionId) || normalize(finding.subscriptionId) === normalize(filters.subscriptionId))
    && (!hasValue(filters.severity) || normalize(finding.severity) === normalize(filters.severity))
    && (!hasValue(filters.category) || normalize(finding.category) === normalize(filters.category))
    && matchSearch(
      [
        finding.title,
        finding.description,
        finding.recommendation,
        finding.resourceName,
        finding.resourceGroup,
        finding.subscriptionId,
        finding.source,
      ],
      filters.search,
    )
  );
}

function matchesRemediationItem(item: DemoRemediationItem, filters: SecurityParams): boolean {
  return (
    (!hasValue(filters.subscriptionId) || normalize(item.subscriptionId) === normalize(filters.subscriptionId))
    && (!hasValue(filters.severity) || normalize(item.severity) === normalize(filters.severity))
    && (!hasValue(filters.category) || normalize(item.category) === normalize(filters.category))
    && matchSearch(
      [
        item.title,
        item.summary,
        item.rationale,
        item.recommendation,
        item.resourceName,
        item.resourceGroup,
        item.playbookSlug,
        item.subscriptionId,
      ],
      filters.search,
    )
  );
}

function countFindingsBySeverity(findings: DemoSecurityFinding[]) {
  return findings.reduce(
    (counts, finding) => {
      switch (normalize(finding.severity)) {
        case "critical":
          counts.critical += 1;
          break;
        case "high":
          counts.high += 1;
          break;
        case "medium":
          counts.medium += 1;
          break;
        case "low":
          counts.low += 1;
          break;
        default:
          counts.informational += 1;
          break;
      }
      return counts;
    },
    { critical: 0, high: 0, medium: 0, low: 0, informational: 0 },
  );
}

export function getDemoCatalogData(params: CatalogParams) {
  const groupPage = parsePage(params.groupPage, 1);
  const resourcePage = parsePage(params.page, 1);
  const groupFilteredResources = sortResources(
    DEMO_CATALOG.resources.items.filter((resource) =>
      matchesCatalogResource(resource, {
        subscriptionId: params.subscriptionId,
        location: params.location,
        type: params.type,
        tagKey: params.tagKey,
        search: params.search,
      })),
  );
  const resourceGroups = buildDemoResourceGroups(groupFilteredResources);
  const resourceItems = groupFilteredResources.filter((resource) =>
    !hasValue(params.resourceGroup) || normalize(resource.resourceGroup) === normalize(params.resourceGroup),
  );
  const resourcePageSize = hasValue(params.resourceGroup) ? 100 : 25;

  return {
    resourceGroups: {
      page: groupPage,
      pageSize: 25,
      totalCount: resourceGroups.length,
      items: paginate(resourceGroups, groupPage, 25),
    },
    resources: {
      page: resourcePage,
      pageSize: resourcePageSize,
      totalCount: resourceItems.length,
      items: paginate(resourceItems, resourcePage, resourcePageSize),
    },
  };
}

export function getDemoInventoryExportData(params: CatalogParams) {
  const items = sortResources(
    DEMO_CATALOG.resources.items.filter((resource) => matchesCatalogResource(resource, params)),
  );

  return {
    resources: {
      totalCount: items.length,
      items,
    },
  };
}

export function getDemoSecurityData(params: SecurityParams) {
  const items = sortSecurityFindings(
    DEMO_SECURITY.securityFindings.items.filter((finding) => matchesSecurityFinding(finding, params)),
  );
  const severityCounts = countFindingsBySeverity(items);
  const subscriptionSummary = buildDemoSubscriptionSummaries(items);
  const scopedSubscription = hasValue(params.subscriptionId)
    ? DEMO_SECURITY.securityOverview.subscriptions.find(
        (subscription) => normalize(subscription.subscriptionId) === normalize(params.subscriptionId),
      )
    : undefined;
  const hasFilter = Object.values(params).some(Boolean);

  return {
    securityOverview: {
      ...DEMO_SECURITY.securityOverview,
      totalFindings: hasFilter ? items.length : DEMO_SECURITY.securityOverview.totalFindings,
      criticalCount: hasFilter ? severityCounts.critical : DEMO_SECURITY.securityOverview.criticalCount,
      highCount: hasFilter ? severityCounts.high : DEMO_SECURITY.securityOverview.highCount,
      mediumCount: hasFilter ? severityCounts.medium : DEMO_SECURITY.securityOverview.mediumCount,
      lowCount: hasFilter ? severityCounts.low : DEMO_SECURITY.securityOverview.lowCount,
      informationalCount: hasFilter ? severityCounts.informational : DEMO_SECURITY.securityOverview.informationalCount,
      activeAlerts: scopedSubscription?.activeAlerts ?? DEMO_SECURITY.securityOverview.activeAlerts,
      secureScorePercent: scopedSubscription?.secureScorePercent ?? DEMO_SECURITY.securityOverview.secureScorePercent,
      subscriptions: subscriptionSummary,
    },
    securityFindings: {
      totalCount: items.length,
      items,
    },
  };
}

export function getDemoRemediationData(params: SecurityParams) {
  const items = sortRemediationItems(
    DEMO_REMEDIATION.securityRemediations.items.filter((item) => matchesRemediationItem(item, params)),
  );

  return {
    securityRemediations: {
      totalCount: items.length,
      readyCount: items.filter((item) => normalize(item.disposition) === "ready").length,
      researchRequiredCount: items.filter((item) => normalize(item.disposition) === "research").length,
      highPriorityCount: items.filter((item) => ["critical", "high"].includes(normalize(item.priority))).length,
      items,
    },
  };
}

export function getDemoRunsData() {
  return DEMO_RUNS;
}

export function getDemoSreData() {
  return DEMO_SRE;
}

export function getDemoResourceDetails(id: string) {
  const resource = DEMO_CATALOG.resources.items.find((item) => item.id === id);
  if (!resource) return null;

  const relatedFindings = DEMO_SECURITY.securityFindings.items.filter(
    (finding) => finding.resourceId === resource.id || normalize(finding.resourceName) === normalize(resource.name),
  );
  const relatedRemediations = DEMO_REMEDIATION.securityRemediations.items.filter(
    (item) => item.resourceId === resource.id || normalize(item.resourceName) === normalize(resource.name),
  );
  const lastSeen = new Date(resource.lastSeenAt);
  const firstSeen = new Date(lastSeen);
  firstSeen.setUTCDate(firstSeen.getUTCDate() - 30);

  return {
    ...resource,
    properties: JSON.stringify(
      {
        demoMode: true,
        provisioningState: "Succeeded",
        firstObservedInDemoAt: firstSeen.toISOString(),
        inferredRiskSignals: relatedFindings.map((finding) => ({
          severity: finding.severity,
          title: finding.title,
        })),
        remediationPlaybooks: relatedRemediations.map((item) => item.playbookSlug),
        tags: Object.fromEntries(resource.tags.map((tag) => [tag.key, tag.value])),
      },
      null,
      2,
    ),
    firstSeenAt: firstSeen.toISOString(),
  };
}

export function getDemoRiskAssessment(subscriptionId?: string): RiskAssessmentData {
  const suffix = subscriptionId ? ` for ${subscriptionId}` : "";

  return {
    generatedAt: "2026-03-17T08:12:05.000Z",
    scopeLabel: subscriptionId ? `Subscription ${subscriptionId}` : "Tenant-wide Azure estate",
    overallRiskScore: subscriptionId ? 78.4 : 84.6,
    posture: subscriptionId ? "High" : "Critical",
    headline: subscriptionId
      ? "Risk posture is high and requires rapid hardening."
      : "Risk posture is critical and requires immediate containment.",
    summary: `Representative demo assessment${suffix} indicates material risk concentration driven by public exposure, weak diagnostics coverage, and a partial remediation backlog. This sample mirrors the type of structured output the live assessment query now produces.`,
    metrics: {
      totalResources: 135,
      totalResourceGroups: 6,
      totalFindings: 83,
      criticalFindings: 3,
      highFindings: 11,
      activeAlerts: 4,
      unhealthyAssessments: 17,
      internetExposedResources: 3,
      publicAccessResources: 5,
      legacyTlsResources: 2,
      tagCoveragePercent: 68.9,
      untaggedResources: 42,
      secureScorePercent: subscriptionId ? 48.7 : 51.3,
      remediationCoveragePercent: 64.3,
      remediationResearchRequiredCount: 5,
      remediationHighPriorityCount: 9,
      overallSreScore: 38.5,
      diagnosticCoveragePercent: 17.8,
      discoveryRuns7d: 14,
      failedDiscoveryRuns7d: 0,
      attackSurfaceRisk: 88.0,
      securityControlRisk: 76.0,
      operationalRisk: 67.0,
      governanceRisk: 51.0,
    },
    findings: [
      {
        id: "attack-surface",
        severity: "Critical",
        category: "Attack Surface",
        title: "Externally reachable services remain exposed",
        summary: "Public ingress, public storage access, and public service endpoints remain visible in the sample tenant.",
        impact: "This materially increases breach likelihood and expands incident blast radius for any successful compromise.",
        evidence: [
          "3 internet-exposed resources detected",
          "5 public-access resources detected",
          "2 resources still permitting legacy TLS",
        ],
      },
      {
        id: "security-controls",
        severity: "High",
        category: "Security Controls",
        title: "Critical and high-severity security findings are accumulating",
        summary: "The sample backlog still contains multiple severe findings with incomplete remediation coverage.",
        impact: "Severe findings increase the probability of compromise and reduce confidence in the overall control baseline.",
        evidence: [
          "3 critical findings",
          "11 high findings",
          "17 unhealthy assessments",
          `Average secure score ${subscriptionId ? "48.7" : "51.3"}%`,
        ],
      },
      {
        id: "operations-visibility",
        severity: "High",
        category: "Operational Readiness",
        title: "Observability coverage is below a trustworthy baseline",
        summary: "Only a minority of primary resources are forwarding diagnostics in the sample environment.",
        impact: "Weak telemetry delays investigations and reduces trust in downstream reporting.",
        evidence: [
          "SRE posture score 38.5",
          "17.8% diagnostic coverage",
          "14 discovery runs in the last 7 days",
          "0 failed discovery runs in the last 7 days",
        ],
      },
      {
        id: "governance-remediation",
        severity: "Medium",
        category: "Governance",
        title: "Asset hygiene and remediation determinism are uneven",
        summary: "The sample estate still has ownership and playbook coverage gaps that slow down action.",
        impact: "Weaker governance makes it harder to route findings, measure accountability, and automate response.",
        evidence: [
          "68.9% tag coverage",
          "42 untagged resources",
          "64.3% remediation playbook coverage",
          "5 remediation items still require manual research",
        ],
      },
    ],
    recommendations: [
      {
        id: "reduce-exposure",
        priority: "Immediate",
        title: "Reduce internet and public endpoint exposure",
        detail: "Prioritize NSGs, storage public access, SQL public network access, and exposed management paths first.",
      },
      {
        id: "burn-down-security-backlog",
        priority: "Immediate",
        title: "Burn down the critical and high-severity security backlog",
        detail: "Treat severe findings as the dominant engineering backlog until exposure and secure score improve materially.",
      },
      {
        id: "expand-observability",
        priority: "Urgent",
        title: "Expand diagnostic settings and alert coverage",
        detail: "Raise telemetry and alert coverage before relying on the platform for assessment-led operations.",
      },
      {
        id: "increase-remediation-determinism",
        priority: "NearTerm",
        title: "Increase deterministic remediation coverage",
        detail: "Turn repeated manual fixes into vetted playbooks so the assessment system can drive repeatable action.",
      },
    ],
  };
}
