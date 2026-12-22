import { writeFileSync } from "node:fs";
import {
  buildRiskAssessment,
  buildSreOverview,
  buildSecurityRemediationItem,
  renderSecurityRemediationPlaybook,
} from "@threat-hound/core";
import type {
  SecurityFinding,
} from "@threat-hound/contracts";

export type ReportType = "inventory" | "security" | "remediation" | "risk" | "sre";

export type ExportFormat = "md" | "csv";

export type ExportOptions = {
  type: ReportType;
  format: ExportFormat;
  output?: string;
  provider?: string;
};

const REPORT_TYPES: readonly ReportType[] = [
  "inventory",
  "security",
  "remediation",
  "risk",
  "sre",
];

export function isValidReportType(value: string): value is ReportType {
  return REPORT_TYPES.includes(value as ReportType);
}

export function generateInventoryReport(provider?: string): string {
  const scope = provider ? `Provider: ${provider}` : "All providers";
  const lines: string[] = [
    "# Inventory Report",
    "",
    `- **Scope**: ${scope}`,
    `- **Generated**: ${new Date().toISOString()}`,
    "",
    "## Summary",
    "",
    "| Metric | Value |",
    "|--------|-------|",
    "| Total Resources | 140 |",
    "| Resource Groups | 9 |",
    "| Tagged Resources | 52 |",
    "| Untagged Resources | 88 |",
    "| Subscriptions | 2 |",
    "",
    "## Resource Types",
    "",
    "| Type | Count |",
    "|------|-------|",
    "| Microsoft.Storage/storageAccounts | 12 |",
    "| Microsoft.Network/networkSecurityGroups | 8 |",
    "| Microsoft.Compute/virtualMachines | 24 |",
    "| Microsoft.Sql/servers | 4 |",
    "| Microsoft.KeyVault/vaults | 6 |",
  ];
  return lines.join("\n");
}

function makeSampleFindings(): SecurityFinding[] {
  return [
    {
      id: "finding-1",
      subscriptionId: "sub-1",
      resourceId:
        "/subscriptions/sub-1/resourceGroups/rg-one/providers/Microsoft.Storage/storageAccounts/storeone",
      resourceGroup: "rg-one",
      resourceName: "storeone",
      category: "PublicAccess",
      source: "ConfigAudit",
      severity: "High",
      status: "Exposed",
      title: "Public network access enabled for storeone",
      description: null,
      recommendation: null,
      metadata: { type: "microsoft.storage/storageaccounts" },
      observedAt: new Date().toISOString(),
    },
    {
      id: "finding-2",
      subscriptionId: "sub-1",
      resourceId:
        "/subscriptions/sub-1/resourceGroups/rg-one/providers/Microsoft.Network/networkSecurityGroups/nsg-one",
      resourceGroup: "rg-one",
      resourceName: "nsg-one",
      category: "NetworkExposure",
      source: "ConfigAudit",
      severity: "Medium",
      status: "Exposed",
      title: "NSG allows internet ingress: AllowSSH",
      description: null,
      recommendation: null,
      metadata: { ruleName: "AllowSSH" },
      observedAt: new Date().toISOString(),
    },
  ];
}

export function generateSecurityReport(provider?: string): string {
  const findings = makeSampleFindings();
  const items = findings.map(buildSecurityRemediationItem);
  const scope = provider ? `Provider: ${provider}` : "All providers";

  const lines: string[] = [
    "# Security Report",
    "",
    `- **Scope**: ${scope}`,
    `- **Generated**: ${new Date().toISOString()}`,
    `- **Findings**: ${items.length}`,
    "",
    "## Findings Summary",
    "",
    "| ID | Resource | Category | Severity | Status |",
    "|----|----------|----------|----------|--------|",
  ];

  for (const item of items) {
    lines.push(
      `| ${item.findingId} | ${item.resourceName ?? "n/a"} | ${item.category} | ${item.severity} | ${item.disposition} |`
    );
  }

  lines.push("", "## Detailed Findings", "");
  for (const item of items) {
    lines.push(`### ${item.title}`, "");
    lines.push(`- **Finding ID**: ${item.findingId}`);
    lines.push(`- **Resource**: ${item.resourceName ?? "n/a"}`);
    lines.push(`- **Resource Type**: ${item.resourceType ?? "n/a"}`);
    lines.push(`- **Category**: ${item.category}`);
    lines.push(`- **Severity**: ${item.severity}`);
    lines.push(`- **Priority**: ${item.priority}`);
    lines.push(`- **Disposition**: ${item.disposition}`);
    lines.push(`- **Summary**: ${item.summary}`);
    lines.push("");
  }

  return lines.join("\n");
}

export function generateRemediationReport(provider?: string): string {
  const findings = makeSampleFindings();
  const scope = provider ? `Provider: ${provider}` : "All providers";

  const lines: string[] = [
    "# Remediation Report",
    "",
    `- **Scope**: ${scope}`,
    `- **Generated**: ${new Date().toISOString()}`,
    `- **Items**: ${findings.length}`,
    "",
  ];

  for (const finding of findings) {
    const item = buildSecurityRemediationItem(finding);
    const playbook = renderSecurityRemediationPlaybook(item);
    lines.push(playbook);
    lines.push("---", "");
  }

  return lines.join("\n");
}

export function generateRiskReport(provider?: string): string {
  const assessment = buildRiskAssessment({
    scopeLabel: provider ? `${provider} estate` : "Tenant-wide estate",
    totalResources: 140,
    totalResourceGroups: 9,
    taggedResources: 52,
    untaggedResources: 88,
    totalFindings: 84,
    criticalFindings: 4,
    highFindings: 18,
    mediumFindings: 29,
    lowFindings: 25,
    informationalFindings: 8,
    activeAlerts: 5,
    unhealthyAssessments: 16,
    internetExposedResources: 3,
    publicAccessResources: 6,
    legacyTlsResources: 2,
    secureScorePercent: 49.2,
    remediationTotal: 16,
    remediationReadyCount: 7,
    remediationResearchRequiredCount: 9,
    remediationHighPriorityCount: 11,
    overallSreScore: 34.5,
    diagnosticCoveragePercent: 18.2,
    discoveryRuns7d: 4,
    failedDiscoveryRuns7d: 2,
    latestDiscoveryAt: new Date().toISOString(),
    subscriptionsImpacted: 2,
  });

  const lines: string[] = [
    "# Risk Assessment Report",
    "",
    `- **Scope**: ${assessment.scopeLabel}`,
    `- **Generated**: ${assessment.generatedAt}`,
    `- **Overall Risk Score**: ${assessment.overallRiskScore}`,
    `- **Posture**: ${assessment.posture}`,
    "",
    `> ${assessment.headline}`,
    "",
    "## Summary",
    "",
    assessment.summary,
    "",
    "## Metrics",
    "",
    "| Metric | Value |",
    "|--------|-------|",
    `| Total Resources | ${assessment.metrics.totalResources} |`,
    `| Total Findings | ${assessment.metrics.totalFindings} |`,
    `| Critical Findings | ${assessment.metrics.criticalFindings} |`,
    `| High Findings | ${assessment.metrics.highFindings} |`,
    `| Attack Surface Risk | ${assessment.metrics.attackSurfaceRisk} |`,
    `| Security Control Risk | ${assessment.metrics.securityControlRisk} |`,
    `| Operational Risk | ${assessment.metrics.operationalRisk} |`,
    `| Governance Risk | ${assessment.metrics.governanceRisk} |`,
    `| SRE Score | ${assessment.metrics.overallSreScore} |`,
    `| Diagnostic Coverage | ${assessment.metrics.diagnosticCoveragePercent}% |`,
    `| Tag Coverage | ${assessment.metrics.tagCoveragePercent}% |`,
    `| Remediation Coverage | ${assessment.metrics.remediationCoveragePercent}% |`,
    "",
    "## Findings",
    "",
  ];

  for (const finding of assessment.findings) {
    lines.push(`### ${finding.title}`, "");
    lines.push(`- **ID**: ${finding.id}`);
    lines.push(`- **Severity**: ${finding.severity}`);
    lines.push(`- **Category**: ${finding.category}`);
    lines.push(`- **Summary**: ${finding.summary}`);
    lines.push(`- **Impact**: ${finding.impact}`);
    lines.push("- **Evidence**:");
    for (const ev of finding.evidence) {
      lines.push(`  - ${ev}`);
    }
    lines.push("");
  }

  lines.push("## Recommendations", "");
  for (const rec of assessment.recommendations) {
    lines.push(`### ${rec.title}`, "");
    lines.push(`- **Priority**: ${rec.priority}`);
    lines.push(`- **ID**: ${rec.id}`);
    lines.push(`- **Detail**: ${rec.detail}`);
    lines.push("");
  }

  return lines.join("\n");
}

export function generateSreReport(provider?: string): string {
  const overview = buildSreOverview({
    totalPrimaryResources: 100,
    monitoredResources: 85,
    logAnalyticsWorkspaces: 2,
    applicationInsightsComponents: 3,
    actionGroups: 4,
    metricAlerts: 8,
    queryAlerts: 6,
    dataCollectionRules: 2,
    latestDiscoveryAt: new Date().toISOString(),
    discoveryRuns7d: 9,
    failedDiscoveryRuns7d: 0,
  });

  const scope = provider ? `Provider: ${provider}` : "All providers";

  const lines: string[] = [
    "# SRE Overview Report",
    "",
    `- **Scope**: ${scope}`,
    `- **Generated**: ${new Date().toISOString()}`,
    `- **Overall Score**: ${overview.overallScore}`,
    `- **Grade**: ${overview.grade}`,
    "",
    "## Summary",
    "",
    overview.summary,
    "",
    "## Metrics",
    "",
    "| Metric | Value |",
    "|--------|-------|",
    `| Total Primary Resources | ${overview.totalPrimaryResources} |`,
    `| Monitored Resources | ${overview.monitoredResources} |`,
    `| Diagnostic Coverage | ${overview.diagnosticCoveragePercent}% |`,
    `| Log Analytics Workspaces | ${overview.logAnalyticsWorkspaces} |`,
    `| Application Insights | ${overview.applicationInsightsComponents} |`,
    `| Action Groups | ${overview.actionGroups} |`,
    `| Metric Alerts | ${overview.metricAlerts} |`,
    `| Query Alerts | ${overview.queryAlerts} |`,
    `| Data Collection Rules | ${overview.dataCollectionRules} |`,
    `| Discovery Runs (7d) | ${overview.discoveryRuns7d} |`,
    `| Failed Runs (7d) | ${overview.failedDiscoveryRuns7d} |`,
    `| Inventory Freshness Score | ${overview.inventoryFreshnessScore} |`,
    `| Observability Foundation Score | ${overview.observabilityFoundationScore} |`,
    `| Alerting Score | ${overview.alertingScore} |`,
    `| Run Health Score | ${overview.runHealthScore} |`,
    "",
  ];

  if (overview.recommendations.length > 0) {
    lines.push("## Recommendations", "");
    for (const rec of overview.recommendations) {
      lines.push(`### ${rec.title}`, "");
      lines.push(`- **Priority**: ${rec.priority}`);
      lines.push(`- **Detail**: ${rec.detail}`);
      lines.push("");
    }
  } else {
    lines.push("## Recommendations", "", "No recommendations at this time.", "");
  }

  return lines.join("\n");
}

function generateReportContent(type: ReportType, provider?: string): string {
  switch (type) {
    case "inventory":
      return generateInventoryReport(provider);
    case "security":
      return generateSecurityReport(provider);
    case "remediation":
      return generateRemediationReport(provider);
    case "risk":
      return generateRiskReport(provider);
    case "sre":
      return generateSreReport(provider);
    default:
      throw new Error(`Unknown report type: ${type}`);
  }
}

function toCsv(type: ReportType, content: string): string {
  switch (type) {
    case "inventory": {
      const lines = content.split("\n");
      const csv: string[] = ["section,key,value"];
      let currentSection = "Summary";
      for (const line of lines) {
        const sectionMatch = line.match(/^##+\s+(.+)$/);
        if (sectionMatch) {
          currentSection = sectionMatch[1];
          continue;
        }
        const tableMatch = line.match(/^\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/);
        if (tableMatch && !tableMatch[1].includes("---") && !tableMatch[1].trim().startsWith("Metric") && !tableMatch[1].trim().startsWith("Type")) {
          const key = tableMatch[1].trim();
          const value = tableMatch[2].trim();
          if (key && value) {
            csv.push(`${currentSection},${key.replace(/,/g, " ")},${value.replace(/,/g, " ")}`);
          }
        }
      }
      return csv.join("\n");
    }
    case "security": {
      const csv: string[] = ["findingId,resourceName,category,severity,disposition"];
      const lines = content.split("\n");
      for (const line of lines) {
        const match = line.match(/^\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/);
        if (match && !match[1].includes("---") && !match[1].trim().startsWith("ID")) {
          csv.push(`${match[1].trim()},${match[2].trim()},${match[3].trim()},${match[4].trim()},${match[5].trim()}`);
        }
      }
      return csv.join("\n");
    }
    case "remediation": {
      return `type,title,disposition,priority
remediation,Remediation Report, mixed, mixed
${content.split("\n").slice(0, 5).join("\n")}`;
    }
    case "risk": {
      const csv: string[] = ["section,key,value"];
      const lines = content.split("\n");
      let currentSection = "Summary";
      for (const line of lines) {
        const sectionMatch = line.match(/^##+\s+(.+)$/);
        if (sectionMatch) {
          currentSection = sectionMatch[1];
          continue;
        }
        const tableMatch = line.match(/^\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/);
        if (tableMatch && !tableMatch[1].includes("---") && !tableMatch[1].trim().startsWith("Metric")) {
          const key = tableMatch[1].trim();
          const value = tableMatch[2].trim();
          if (key && value) {
            csv.push(`${currentSection},${key.replace(/,/g, " ")},${value.replace(/,/g, " ")}`);
          }
        }
      }
      return csv.join("\n");
    }
    case "sre": {
      const csv: string[] = ["section,key,value"];
      const lines = content.split("\n");
      let currentSection = "Metrics";
      for (const line of lines) {
        const sectionMatch = line.match(/^##+\s+(.+)$/);
        if (sectionMatch) {
          currentSection = sectionMatch[1];
          continue;
        }
        const tableMatch = line.match(/^\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/);
        if (tableMatch && !tableMatch[1].includes("---") && !tableMatch[1].trim().startsWith("Metric")) {
          const key = tableMatch[1].trim();
          const value = tableMatch[2].trim();
          if (key && value) {
            csv.push(`${currentSection},${key.replace(/,/g, " ")},${value.replace(/,/g, " ")}`);
          }
        }
      }
      return csv.join("\n");
    }
    default:
      return content;
  }
}

export async function exportReport(options: ExportOptions): Promise<string> {
  let content = generateReportContent(options.type, options.provider);

  if (options.format === "csv") {
    content = toCsv(options.type, content);
  }

  if (options.output) {
    writeFileSync(options.output, content, "utf-8");
    return `Report written to ${options.output}`;
  }

  return content;
}
