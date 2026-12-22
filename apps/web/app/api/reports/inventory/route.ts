import { NextRequest, NextResponse } from "next/server";
import { graphQL, isBackendUnavailable } from "../../../../lib/api";
import { getDemoInventoryExportData } from "../../../../lib/demo-mode";
import { escapeMarkdownCell, toCsv as serializeCsv } from "../../../../lib/report-utils";

type InventoryExportQuery = {
  resources: {
    totalCount: number;
    items: Array<{
      id: string;
      name: string;
      type: string;
      location: string;
      subscriptionId: string;
      resourceGroup?: string | null;
      tags: Array<{ key: string; value: string }>;
      lastSeenAt: string;
    }>;
  };
};

const QUERY = `
query InventoryExport($filter: ResourceFilter) {
  resources(filter: $filter, pageSize: 5000) {
    totalCount
    items {
      id name type location subscriptionId resourceGroup
      tags { key value }
      lastSeenAt
    }
  }
}
`;

function toCsv(data: InventoryExportQuery): string {
  const rows: string[][] = [];
  rows.push([
    "id", "name", "type", "location", "subscriptionId",
    "resourceGroup", "tags", "lastSeenAt",
  ]);
  for (const r of data.resources.items) {
    rows.push([
      r.id, r.name, r.type, r.location, r.subscriptionId,
      r.resourceGroup ?? "",
      r.tags.map((t) => `${t.key}=${t.value}`).join("; "),
      r.lastSeenAt,
    ]);
  }
  return serializeCsv(rows);
}

function toMarkdown(data: InventoryExportQuery, date: string): string {
  const lines: string[] = [];
  lines.push("# Threat Hound Resource Inventory");
  lines.push(`*Generated: ${date} — ${data.resources.totalCount} resources*`);
  lines.push("");

  const byType: Record<string, typeof data.resources.items> = {};
  for (const r of data.resources.items) {
    const short = r.type.split("/").pop() ?? r.type;
    byType[short] = byType[short] ?? [];
    byType[short].push(r);
  }

  lines.push("## Summary by Resource Type");
  lines.push("");
  lines.push("| Type | Count |");
  lines.push("|------|-------|");
  for (const [type, items] of Object.entries(byType).sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`| ${escapeMarkdownCell(type)} | ${items.length} |`);
  }
  lines.push("");
  lines.push("## Full Resource List");
  lines.push("");
  lines.push("| Name | Type | Location | Resource Group | Subscription | Last Seen |");
  lines.push("|------|------|----------|----------------|--------------|-----------|");
  for (const r of data.resources.items) {
    lines.push(
      `| ${escapeMarkdownCell(r.name)} | ${escapeMarkdownCell(r.type.split("/").pop())} | ${escapeMarkdownCell(r.location)} | ${escapeMarkdownCell(r.resourceGroup ?? "-")} | ${escapeMarkdownCell(r.subscriptionId)} | ${escapeMarkdownCell(r.lastSeenAt.slice(0, 10))} |`
    );
  }
  lines.push("");

  return lines.join("\n");
}

function parseInventoryFilter(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  return {
    subscriptionId: searchParams.get("subscriptionId") ?? undefined,
    resourceGroup: searchParams.get("resourceGroup") ?? undefined,
    resourceType: searchParams.get("type") ?? undefined,
    location: searchParams.get("location") ?? undefined,
    tagKey: searchParams.get("tagKey") ?? undefined,
    search: searchParams.get("search") ?? undefined,
  };
}

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") ?? "csv";
  const date = new Date().toISOString().slice(0, 10);
  const filter = parseInventoryFilter(request);
  const hasFilter = Object.values(filter).some(Boolean);

  let data: InventoryExportQuery;
  try {
    data = await graphQL<InventoryExportQuery>(QUERY, {
      filter: hasFilter ? filter : undefined,
    });
  } catch (err) {
    if (!isBackendUnavailable(err)) {
      const detail = err instanceof Error ? err.message : "Unknown error";
      return NextResponse.json({ error: "Export failed", detail }, { status: 500 });
    }

    data = getDemoInventoryExportData({
      subscriptionId: filter.subscriptionId,
      resourceGroup: filter.resourceGroup,
      location: filter.location,
      type: filter.resourceType,
      tagKey: filter.tagKey,
      search: filter.search,
    });
  }

  const headers: Record<string, string> = {};
  if (data.resources.totalCount > data.resources.items.length) {
    headers["X-Threat-Hound-Partial-Export"] = "true";
  }

  if (format === "md") {
    return new NextResponse(toMarkdown(data, date), {
      headers: {
        ...headers,
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="resource-inventory-${date}.md"`,
      },
    });
  }

  return new NextResponse(toCsv(data), {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="resource-inventory-${date}.csv"`,
    },
  });
}
