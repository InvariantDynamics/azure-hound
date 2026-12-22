import { NextRequest, NextResponse } from "next/server";
import { graphQL, isBackendUnavailable } from "../../../../lib/api";
import { getDemoSecurityData } from "../../../../lib/demo-mode";
import { escapeMarkdownText, toCsv as serializeCsv } from "../../../../lib/report-utils";

type SecurityExportQuery = {
  securityOverview: {
    totalFindings: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    informationalCount: number;
    activeAlerts: number;
    internetExposedResources: number;
    publicAccessResources: number;
    legacyTlsResources: number;
    secureScorePercent?: number | null;
  };
  securityFindings: {
    totalCount: number;
    items: Array<{
      id: string;
      subscriptionId: string;
      resourceId?: string | null;
      resourceGroup?: string | null;
      resourceName?: string | null;
      category: string;
      source: string;
      severity: string;
      status: string;
      title: string;
      description?: string | null;
      recommendation?: string | null;
      observedAt: string;
    }>;
  };
};

const QUERY = `
query SecurityExport($subscriptionId: String, $filter: SecurityFindingFilter) {
  securityOverview(subscriptionId: $subscriptionId) {
    totalFindings criticalCount highCount mediumCount lowCount informationalCount
    activeAlerts internetExposedResources publicAccessResources
    legacyTlsResources secureScorePercent
  }
  securityFindings(filter: $filter, limit: 5000) {
    totalCount
    items {
      id subscriptionId resourceId resourceGroup resourceName
      category source severity status title description recommendation observedAt
    }
  }
}
`;

function toCsv(data: SecurityExportQuery): string {
  const rows: string[][] = [];
  rows.push([
    "id", "severity", "status", "title", "category", "source",
    "subscriptionId", "resourceName", "resourceGroup", "resourceId",
    "recommendation", "description", "observedAt",
  ]);
  for (const f of data.securityFindings.items) {
    rows.push([
      f.id, f.severity, f.status, f.title, f.category, f.source,
      f.subscriptionId, f.resourceName ?? "", f.resourceGroup ?? "", f.resourceId ?? "",
      f.recommendation ?? "", f.description ?? "", f.observedAt,
    ]);
  }
  return serializeCsv(rows);
}

function toMarkdown(data: SecurityExportQuery, date: string): string {
  const ov = data.securityOverview;
  const lines: string[] = [];
  lines.push("# Security Findings Report");
  lines.push(`*Generated: ${date}*`);
  lines.push("");
  lines.push("## Overview");
  lines.push("");
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Total Findings | ${ov.totalFindings} |`);
  lines.push(`| Critical | ${ov.criticalCount} |`);
  lines.push(`| High | ${ov.highCount} |`);
  lines.push(`| Medium | ${ov.mediumCount} |`);
  lines.push(`| Low | ${ov.lowCount} |`);
  lines.push(`| Informational | ${ov.informationalCount} |`);
  lines.push(`| Active Alerts | ${ov.activeAlerts} |`);
  lines.push(`| Internet Exposed Resources | ${ov.internetExposedResources} |`);
  lines.push(`| Public Access Resources | ${ov.publicAccessResources} |`);
  lines.push(`| Legacy TLS Resources | ${ov.legacyTlsResources} |`);
  if (ov.secureScorePercent != null) {
    lines.push(`| Secure Score | ${ov.secureScorePercent.toFixed(1)}% |`);
  }
  lines.push("");
  lines.push("## Findings");
  lines.push("");

  const bySeverity = ["Critical", "High", "Medium", "Low", "Informational"];
  for (const sev of bySeverity) {
    const items = data.securityFindings.items.filter(
      (f) => f.severity.toLowerCase() === sev.toLowerCase()
    );
    if (items.length === 0) continue;
    lines.push(`### ${sev} (${items.length})`);
    lines.push("");
    for (const f of items) {
      lines.push(`#### ${escapeMarkdownText(f.title)}`);
      lines.push(`- **Status:** ${escapeMarkdownText(f.status)}`);
      lines.push(`- **Category:** ${escapeMarkdownText(f.category)}`);
      lines.push(`- **Source:** ${escapeMarkdownText(f.source)}`);
      if (f.resourceName) lines.push(`- **Resource:** ${escapeMarkdownText(f.resourceName)}`);
      if (f.resourceGroup) lines.push(`- **Resource Group:** ${escapeMarkdownText(f.resourceGroup)}`);
      lines.push(`- **Subscription:** ${escapeMarkdownText(f.subscriptionId)}`);
      lines.push(`- **Observed:** ${escapeMarkdownText(f.observedAt.slice(0, 19).replace("T", " "))}`);
      if (f.recommendation) lines.push(`- **Recommendation:** ${escapeMarkdownText(f.recommendation)}`);
      else if (f.description) lines.push(`- **Description:** ${escapeMarkdownText(f.description)}`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

function parseSecurityFilter(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  return {
    subscriptionId: searchParams.get("subscriptionId") ?? undefined,
    severity: searchParams.get("severity") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    search: searchParams.get("search") ?? undefined,
  };
}

function countFindingsBySeverity(items: SecurityExportQuery["securityFindings"]["items"]) {
  return items.reduce(
    (counts, finding) => {
      switch (finding.severity.toLowerCase()) {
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

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") ?? "csv";
  const date = new Date().toISOString().slice(0, 10);
  const filter = parseSecurityFilter(request);
  const hasFilter = Object.values(filter).some(Boolean);

  let data: SecurityExportQuery;
  try {
    data = await graphQL<SecurityExportQuery>(QUERY, {
      subscriptionId: filter.subscriptionId,
      filter: hasFilter ? filter : undefined,
    });
  } catch (err) {
    if (!isBackendUnavailable(err)) {
      const detail = err instanceof Error ? err.message : "Unknown error";
      return NextResponse.json({ error: "Export failed", detail }, { status: 500 });
    }

    data = getDemoSecurityData(filter);
  }

  if (filter.severity || filter.category || filter.search) {
    const counts = countFindingsBySeverity(data.securityFindings.items);
    data = {
      ...data,
      securityOverview: {
        ...data.securityOverview,
        totalFindings: data.securityFindings.totalCount,
        criticalCount: counts.critical,
        highCount: counts.high,
        mediumCount: counts.medium,
        lowCount: counts.low,
        informationalCount: counts.informational,
      },
    };
  }

  const headers: Record<string, string> = {};
  if (data.securityFindings.totalCount > data.securityFindings.items.length) {
    headers["X-Threat-Hound-Partial-Export"] = "true";
  }

  if (format === "md") {
    return new NextResponse(toMarkdown(data, date), {
      headers: {
        ...headers,
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="security-findings-${date}.md"`,
      },
    });
  }

  return new NextResponse(toCsv(data), {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="security-findings-${date}.csv"`,
    },
  });
}
