import type { SecurityEvidenceEvent } from "@threat-hound/contracts";

export interface CloudflareEventsMarkdownOptions {
  readonly scopeLabel?: string;
  readonly generatedAt?: string;
}

function compareEvents(left: SecurityEvidenceEvent, right: SecurityEvidenceEvent): number {
  return (
    right.occurredAt.localeCompare(left.occurredAt) ||
    left.source.localeCompare(right.source) ||
    left.eventType.localeCompare(right.eventType) ||
    left.resourceExternalId.localeCompare(right.resourceExternalId)
  );
}

function normalizeCell(value: string | null): string {
  if (value === null || value.trim().length === 0) {
    return "-";
  }

  return value.replaceAll("|", "\\|").replaceAll("\n", " ").trim();
}

export function renderCloudflareEventsMarkdownReport(
  events: readonly SecurityEvidenceEvent[],
  options: CloudflareEventsMarkdownOptions = {},
): string {
  const scopeLabel = options.scopeLabel ?? "Cloudflare events";
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const ordered = events.slice().sort(compareEvents);

  const lines: string[] = [
    "# Cloudflare Event Report",
    "",
    `- **Scope**: ${scopeLabel}`,
    `- **Generated At**: ${generatedAt}`,
    `- **Events**: ${ordered.length}`,
    "",
    "## Events",
    "",
    "| occurredAt | source | eventType | severity | resourceExternalId | domain | ip | correlationIds |",
    "|------------|--------|-----------|----------|--------------------|--------|----|----------------|",
  ];

  for (const event of ordered) {
    lines.push(
      `| ${normalizeCell(event.occurredAt)} | ${normalizeCell(event.source)} | ${normalizeCell(event.eventType)} | ${normalizeCell(event.severity)} | ${normalizeCell(event.resourceExternalId)} | ${normalizeCell(event.domain)} | ${normalizeCell(event.ip)} | ${normalizeCell(event.correlationIds.join(";"))} |`,
    );
  }

  return lines.join("\n");
}
