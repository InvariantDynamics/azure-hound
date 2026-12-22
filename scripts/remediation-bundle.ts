import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SecurityFinding } from "@threat-hound/contracts";
import { buildSecurityRemediationItem, renderSecurityRemediationPlaybook } from "@threat-hound/core";

type BundleOptions = {
  outputRoot: string;
  tenantName?: string;
  timestamp?: string;
};

type BundleItem = ReturnType<typeof buildSecurityRemediationItem> & {
  playbookPath: string;
};

type SortableItem = ReturnType<typeof buildSecurityRemediationItem>;

export async function writeSecurityRemediationBundle(
  findings: SecurityFinding[],
  options: BundleOptions,
): Promise<{
  directory: string;
  csvPath: string;
  jsonPath: string;
  summaryPath: string;
  playbookDirectory: string;
  readyCount: number;
  researchRequiredCount: number;
  highPriorityCount: number;
  totalCount: number;
}> {
  const timestamp = (options.timestamp ?? new Date().toISOString()).replace(/[:]/g, "-");
  const directory = path.join(options.outputRoot, `security-remediation-${timestamp}`);
  const playbookDirectory = path.join(directory, "playbooks");
  await mkdir(playbookDirectory, { recursive: true });

  const sortedItems = findings
    .map((finding) => buildSecurityRemediationItem(finding))
    .sort((left, right) => compareItems(left, right));

  const items: BundleItem[] = [];

  for (const [index, item] of sortedItems.entries()) {
    const fileName = `${String(index + 1).padStart(3, "0")}-${item.playbookSlug}.md`;
    const relativePath = path.join("playbooks", fileName);
    const absolutePath = path.join(directory, relativePath);
    await writeFile(absolutePath, renderSecurityRemediationPlaybook(item), "utf-8");
    items.push({
      ...item,
      playbookPath: relativePath,
    });
  }

  const csvPath = path.join(directory, "remediation-list.csv");
  const jsonPath = path.join(directory, "remediation-list.json");
  const summaryPath = path.join(directory, "README.md");

  const csv = [
    [
      "priority",
      "disposition",
      "category",
      "severity",
      "subscriptionId",
      "resourceGroup",
      "resourceName",
      "resourceType",
      "title",
      "summary",
      "playbookPath",
    ].join(","),
    ...items.map((item) =>
      [
        item.priority,
        item.disposition,
        item.category,
        item.severity,
        item.subscriptionId,
        item.resourceGroup ?? "",
        item.resourceName ?? "",
        item.resourceType ?? "",
        item.title,
        item.summary,
        item.playbookPath,
      ]
        .map(csvEscape)
        .join(","),
    ),
  ].join("\n");

  const readyCount = items.filter((item) => item.disposition === "Ready").length;
  const researchRequiredCount = items.filter((item) => item.disposition === "ResearchRequired").length;
  const highPriorityCount = items.filter((item) => item.priority === "High").length;

  const summary = [
    "# Security Remediation Bundle",
    "",
    `- Tenant: ${options.tenantName ?? "unknown"}`,
    `- Generated at: ${new Date().toISOString()}`,
    `- Total items: ${items.length}`,
    `- High priority: ${highPriorityCount}`,
    `- Ready for deterministic CLI remediation: ${readyCount}`,
    `- Research required: ${researchRequiredCount}`,
    "",
    "## Files",
    "",
    "- `remediation-list.csv`: flat export for tracking and assignment",
    "- `remediation-list.json`: machine-readable export",
    "- `playbooks/*.md`: one Markdown playbook per remediation item",
    "",
    "## Priority Rules",
    "",
    "- `High`: high-severity issues and any item that needs manual research",
    "- `Medium`: medium-severity items with a deterministic CLI action",
    "- `Low`: low/informational items with a deterministic CLI action",
    "",
    "## Research Required",
    "",
    "Items marked `ResearchRequired` do not have a safe generic fix encoded in this tool. Treat them as high priority for manual investigation before making production changes.",
    "",
  ].join("\n");

  await Promise.all([
    writeFile(csvPath, csv, "utf-8"),
    writeFile(jsonPath, JSON.stringify(items, null, 2), "utf-8"),
    writeFile(summaryPath, summary, "utf-8"),
  ]);

  return {
    directory,
    csvPath,
    jsonPath,
    summaryPath,
    playbookDirectory,
    readyCount,
    researchRequiredCount,
    highPriorityCount,
    totalCount: items.length,
  };
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function compareItems(left: SortableItem, right: SortableItem): number {
  return (
    priorityScore(right.priority) - priorityScore(left.priority) ||
    dispositionScore(right.disposition) - dispositionScore(left.disposition) ||
    left.title.localeCompare(right.title)
  );
}

function priorityScore(priority: string): number {
  return priority === "High" ? 3 : priority === "Medium" ? 2 : 1;
}

function dispositionScore(disposition: string): number {
  return disposition === "ResearchRequired" ? 2 : 1;
}
