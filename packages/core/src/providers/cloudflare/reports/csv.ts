import type { ProviderFinding } from "@threat-hound/contracts";

export interface CloudflarePostureCsvOptions {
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

function escapeCsv(value: string): string {
  const escaped = value.replaceAll("\"", "\"\"").replaceAll("\n", " ");
  return `"${escaped}"`;
}

export function renderCloudflarePostureCsvReport(
  findings: readonly ProviderFinding[],
  options: CloudflarePostureCsvOptions = {},
): string {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const orderedFindings = findings.slice().sort(compareFindings);

  const rows: string[] = [
    "generatedAt,findingKey,title,severity,status,resourceExternalId,evidenceSummary",
  ];

  for (const finding of orderedFindings) {
    rows.push(
      [
        escapeCsv(generatedAt),
        escapeCsv(finding.findingKey),
        escapeCsv(finding.title),
        escapeCsv(finding.severity),
        escapeCsv(finding.status),
        escapeCsv(finding.resourceExternalId),
        escapeCsv(summarizeEvidence(finding)),
      ].join(","),
    );
  }

  return rows.join("\n");
}
