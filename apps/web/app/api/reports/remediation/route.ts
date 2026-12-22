import { NextRequest, NextResponse } from "next/server";
import { graphQL, isBackendUnavailable } from "../../../../lib/api";
import { getDemoRemediationData } from "../../../../lib/demo-mode";
import { escapeMarkdownText, toCsv as serializeCsv } from "../../../../lib/report-utils";

type RemediationExportQuery = {
  securityRemediations: {
    totalCount: number;
    items: Array<{
      id: string;
      subscriptionId: string;
      resourceId?: string | null;
      resourceGroup?: string | null;
      resourceName?: string | null;
      resourceType?: string | null;
      category: string;
      severity: string;
      priority: string;
      disposition: string;
      title: string;
      summary: string;
      rationale: string;
      recommendation?: string | null;
      playbookSlug: string;
      azCliSteps: string[];
      validationSteps: string[];
    }>;
  };
};

const QUERY = `
query RemediationExport($filter: SecurityFindingFilter) {
  securityRemediations(filter: $filter, limit: 5000) {
    totalCount
    items {
      id subscriptionId resourceId resourceGroup resourceName resourceType
      category severity priority disposition title summary rationale
      recommendation playbookSlug azCliSteps validationSteps
    }
  }
}
`;

function toCsv(data: RemediationExportQuery): string {
  const rows: string[][] = [];
  rows.push([
    "id", "priority", "severity", "disposition", "title", "summary",
    "category", "subscriptionId", "resourceName", "resourceGroup", "resourceType",
    "rationale", "recommendation", "playbookSlug", "azCliSteps", "validationSteps",
  ]);
  for (const item of data.securityRemediations.items) {
    rows.push([
      item.id, item.priority, item.severity, item.disposition, item.title, item.summary,
      item.category, item.subscriptionId, item.resourceName ?? "", item.resourceGroup ?? "",
      item.resourceType ?? "", item.rationale, item.recommendation ?? "",
      item.playbookSlug, item.azCliSteps.join(" | "), item.validationSteps.join(" | "),
    ]);
  }
  return serializeCsv(rows);
}

function toMarkdown(data: RemediationExportQuery, date: string): string {
  const lines: string[] = [];
  lines.push("# Security Remediation Queue");
  lines.push(`*Generated: ${date} — ${data.securityRemediations.totalCount} items*`);
  lines.push("");

  const byPriority = ["critical", "high", "medium", "low"];
  for (const pri of byPriority) {
    const items = data.securityRemediations.items.filter(
      (i) => i.priority.toLowerCase() === pri
    );
    if (items.length === 0) continue;
    lines.push(`## ${pri.charAt(0).toUpperCase() + pri.slice(1)} Priority (${items.length})`);
    lines.push("");
    for (const [idx, item] of items.entries()) {
      lines.push(`### ${String(idx + 1).padStart(3, "0")}-${escapeMarkdownText(item.playbookSlug)}`);
      lines.push(`**${escapeMarkdownText(item.title)}**`);
      lines.push("");
      lines.push(`- **Severity:** ${escapeMarkdownText(item.severity)}`);
      lines.push(`- **Disposition:** ${escapeMarkdownText(item.disposition)}`);
      lines.push(`- **Category:** ${escapeMarkdownText(item.category)}`);
      if (item.resourceName) lines.push(`- **Resource:** ${escapeMarkdownText(item.resourceName)}`);
      if (item.resourceGroup) lines.push(`- **Resource Group:** ${escapeMarkdownText(item.resourceGroup)}`);
      lines.push(`- **Subscription:** ${escapeMarkdownText(item.subscriptionId)}`);
      lines.push("");
      lines.push(`**Summary:** ${escapeMarkdownText(item.summary)}`);
      lines.push("");
      lines.push(`**Rationale:** ${escapeMarkdownText(item.rationale)}`);
      lines.push("");
      if (item.azCliSteps.length > 0) {
        lines.push("**CLI Playbook:**");
        lines.push("```bash");
        lines.push(item.azCliSteps.join("\n"));
        lines.push("```");
        lines.push("");
      }
      if (item.validationSteps.length > 0) {
        lines.push("**Validation:**");
        for (const step of item.validationSteps) {
          lines.push(`- ${step}`);
        }
        lines.push("");
      }
      lines.push("---");
      lines.push("");
    }
  }

  return lines.join("\n");
}

function parseRemediationFilter(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  return {
    subscriptionId: searchParams.get("subscriptionId") ?? undefined,
    severity: searchParams.get("severity") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    search: searchParams.get("search") ?? undefined,
  };
}

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") ?? "csv";
  const date = new Date().toISOString().slice(0, 10);
  const filter = parseRemediationFilter(request);
  const hasFilter = Object.values(filter).some(Boolean);

  let data: RemediationExportQuery;
  try {
    data = await graphQL<RemediationExportQuery>(QUERY, {
      filter: hasFilter ? filter : undefined,
    });
  } catch (err) {
    if (!isBackendUnavailable(err)) {
      const detail = err instanceof Error ? err.message : "Unknown error";
      return NextResponse.json({ error: "Export failed", detail }, { status: 500 });
    }

    data = getDemoRemediationData(filter);
  }

  if (format === "md") {
    return new NextResponse(toMarkdown(data, date), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="remediation-queue-${date}.md"`,
      },
    });
  }

  return new NextResponse(toCsv(data), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="remediation-queue-${date}.csv"`,
    },
  });
}
