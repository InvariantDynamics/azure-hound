import { NextRequest, NextResponse } from "next/server";
import { graphQL, isBackendUnavailable } from "../../../../lib/api";
import { getDemoSreData } from "../../../../lib/demo-mode";
import { escapeMarkdownText, toCsv as serializeCsv } from "../../../../lib/report-utils";

type SreExportQuery = {
  sreOverview: {
    overallScore: number;
    grade: string;
    summary: string;
    inventoryFreshnessScore: number;
    observabilityFoundationScore: number;
    alertingScore: number;
    runHealthScore: number;
    totalPrimaryResources: number;
    monitoredResources: number;
    diagnosticCoveragePercent: number;
    logAnalyticsWorkspaces: number;
    applicationInsightsComponents: number;
    actionGroups: number;
    metricAlerts: number;
    queryAlerts: number;
    dataCollectionRules: number;
    latestDiscoveryAt?: string | null;
    discoveryRuns7d: number;
    failedDiscoveryRuns7d: number;
    recommendations: Array<{ priority: string; title: string; detail: string }>;
  };
};

const QUERY = `
query SreExport($subscriptionId: String) {
  sreOverview(subscriptionId: $subscriptionId) {
    overallScore grade summary
    inventoryFreshnessScore observabilityFoundationScore alertingScore runHealthScore
    totalPrimaryResources monitoredResources diagnosticCoveragePercent
    logAnalyticsWorkspaces applicationInsightsComponents
    actionGroups metricAlerts queryAlerts dataCollectionRules
    latestDiscoveryAt discoveryRuns7d failedDiscoveryRuns7d
    recommendations { priority title detail }
  }
}
`;

function toMarkdown(data: SreExportQuery, date: string): string {
  const ov = data.sreOverview;
  const lines: string[] = [];
  lines.push("# SRE Posture Report");
  lines.push(`*Generated: ${date}*`);
  lines.push("");
  lines.push("## Scores");
  lines.push("");
  lines.push("| Dimension | Score |");
  lines.push("|-----------|-------|");
  lines.push(`| **Overall** | **${ov.overallScore.toFixed(1)} (${ov.grade})** |`);
  lines.push(`| Inventory Freshness | ${ov.inventoryFreshnessScore.toFixed(1)} |`);
  lines.push(`| Observability Foundation | ${ov.observabilityFoundationScore.toFixed(1)} |`);
  lines.push(`| Alerting | ${ov.alertingScore.toFixed(1)} |`);
  lines.push(`| Run Health | ${ov.runHealthScore.toFixed(1)} |`);
  lines.push("");
  lines.push("## Assessment");
  lines.push("");
  lines.push(escapeMarkdownText(ov.summary));
  lines.push("");
  lines.push("## Coverage");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("|--------|-------|");
  lines.push(`| Diagnostic Coverage | ${ov.diagnosticCoveragePercent.toFixed(1)}% |`);
  lines.push(`| Monitored Resources | ${ov.monitoredResources} of ${ov.totalPrimaryResources} |`);
  lines.push(`| Log Analytics Workspaces | ${ov.logAnalyticsWorkspaces} |`);
  lines.push(`| Application Insights | ${ov.applicationInsightsComponents} |`);
  lines.push(`| Action Groups | ${ov.actionGroups} |`);
  lines.push(`| Metric Alerts | ${ov.metricAlerts} |`);
  lines.push(`| Query Alerts | ${ov.queryAlerts} |`);
  lines.push(`| Data Collection Rules | ${ov.dataCollectionRules} |`);
  lines.push(`| Discovery Runs (7d) | ${ov.discoveryRuns7d} |`);
  lines.push(`| Failed Discovery Runs (7d) | ${ov.failedDiscoveryRuns7d} |`);
  if (ov.latestDiscoveryAt) {
    lines.push(`| Latest Discovery | ${ov.latestDiscoveryAt.slice(0, 19).replace("T", " ")} |`);
  }
  lines.push("");
  if (ov.recommendations.length > 0) {
    lines.push("## Recommended Next Steps");
    lines.push("");
    for (const r of ov.recommendations) {
      lines.push(`- **[${escapeMarkdownText(r.priority)}] ${escapeMarkdownText(r.title)}:** ${escapeMarkdownText(r.detail)}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function toCsv(data: SreExportQuery): string {
  const ov = data.sreOverview;
  const rows: string[][] = [];
  rows.push(["metric", "value"]);
  rows.push(["overallScore", String(ov.overallScore.toFixed(1))]);
  rows.push(["grade", ov.grade]);
  rows.push(["inventoryFreshnessScore", String(ov.inventoryFreshnessScore.toFixed(1))]);
  rows.push(["observabilityFoundationScore", String(ov.observabilityFoundationScore.toFixed(1))]);
  rows.push(["alertingScore", String(ov.alertingScore.toFixed(1))]);
  rows.push(["runHealthScore", String(ov.runHealthScore.toFixed(1))]);
  rows.push(["diagnosticCoveragePercent", String(ov.diagnosticCoveragePercent.toFixed(1))]);
  rows.push(["monitoredResources", String(ov.monitoredResources)]);
  rows.push(["totalPrimaryResources", String(ov.totalPrimaryResources)]);
  rows.push(["logAnalyticsWorkspaces", String(ov.logAnalyticsWorkspaces)]);
  rows.push(["applicationInsightsComponents", String(ov.applicationInsightsComponents)]);
  rows.push(["actionGroups", String(ov.actionGroups)]);
  rows.push(["metricAlerts", String(ov.metricAlerts)]);
  rows.push(["queryAlerts", String(ov.queryAlerts)]);
  rows.push(["dataCollectionRules", String(ov.dataCollectionRules)]);
  rows.push(["discoveryRuns7d", String(ov.discoveryRuns7d)]);
  rows.push(["failedDiscoveryRuns7d", String(ov.failedDiscoveryRuns7d)]);
  return serializeCsv(rows);
}

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") ?? "md";
  const date = new Date().toISOString().slice(0, 10);
  const subscriptionId = request.nextUrl.searchParams.get("subscriptionId") ?? undefined;

  let data: SreExportQuery;
  try {
    data = await graphQL<SreExportQuery>(QUERY, { subscriptionId });
  } catch (err) {
    if (!isBackendUnavailable(err)) {
      const detail = err instanceof Error ? err.message : "Unknown error";
      return NextResponse.json({ error: "Export failed", detail }, { status: 500 });
    }

    data = getDemoSreData();
  }

  if (format === "csv") {
    return new NextResponse(toCsv(data), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sre-posture-${date}.csv"`,
      },
    });
  }

  return new NextResponse(toMarkdown(data, date), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="sre-posture-${date}.md"`,
    },
  });
}
