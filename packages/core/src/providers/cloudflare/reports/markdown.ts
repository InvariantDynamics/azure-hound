import type { ProviderFinding } from "@threat-hound/contracts";

export interface CloudflarePostureMarkdownOptions {
  readonly scopeLabel?: string;
  readonly generatedAt?: string;
}

const SEVERITY_RANK: Record<ProviderFinding["severity"], number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
  Informational: 4,
  Unknown: 5,
};

function compareFindings(a: ProviderFinding, b: ProviderFinding): number {
  const bySeverity = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
  if (bySeverity !== 0) {
    return bySeverity;
  }

  return (
    a.findingKey.localeCompare(b.findingKey) ||
    a.resourceExternalId.localeCompare(b.resourceExternalId) ||
    a.title.localeCompare(b.title) ||
    a.status.localeCompare(b.status)
  );
}

function summarizeEvidence(finding: ProviderFinding): string {
  if (finding.evidence.length === 0) {
    return "no evidence";
  }

  const first = finding.evidence[0];
  return `${first.source}:${first.eventType}@${first.occurredAt}`;
}

function sanitizeMarkdownCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ").trim();
}

export function renderCloudflarePostureMarkdownReport(
  findings: readonly ProviderFinding[],
  options: CloudflarePostureMarkdownOptions = {},
): string {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const scopeLabel = options.scopeLabel ?? "Cloudflare";
  const orderedFindings = findings.slice().sort(compareFindings);

  const lines: string[] = [
    "# Cloudflare Posture Assessment",
    "",
    `- **Scope**: ${scopeLabel}`,
    `- **Generated At**: ${generatedAt}`,
    `- **Findings**: ${orderedFindings.length}`,
    "",
    "## Findings",
    "",
    "| findingKey | title | severity | status | resourceExternalId | evidenceSummary |",
    "|------------|-------|----------|--------|--------------------|-----------------|",
  ];

  for (const finding of orderedFindings) {
    lines.push(
      `| ${sanitizeMarkdownCell(finding.findingKey)} | ${sanitizeMarkdownCell(finding.title)} | ${sanitizeMarkdownCell(finding.severity)} | ${sanitizeMarkdownCell(finding.status)} | ${sanitizeMarkdownCell(finding.resourceExternalId)} | ${sanitizeMarkdownCell(summarizeEvidence(finding))} |`,
    );
  }

  return lines.join("\n");
}
