import type { SecurityEvidenceEvent } from "@threat-hound/contracts";

export interface CloudflareEventsCsvOptions {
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

function escapeCsv(value: string): string {
  return `"${value.replaceAll("\"", "\"\"").replaceAll("\n", " ")}"`;
}

function normalize(value: string | null): string {
  if (value === null || value.trim().length === 0) {
    return "";
  }

  return value.trim();
}

export function renderCloudflareEventsCsvReport(
  events: readonly SecurityEvidenceEvent[],
  options: CloudflareEventsCsvOptions = {},
): string {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const ordered = events.slice().sort(compareEvents);

  const rows = [
    "generatedAt,occurredAt,source,eventType,severity,resourceExternalId,domain,ip,correlationIds",
  ];

  for (const event of ordered) {
    rows.push(
      [
        escapeCsv(generatedAt),
        escapeCsv(normalize(event.occurredAt)),
        escapeCsv(normalize(event.source)),
        escapeCsv(normalize(event.eventType)),
        escapeCsv(normalize(event.severity)),
        escapeCsv(normalize(event.resourceExternalId)),
        escapeCsv(normalize(event.domain)),
        escapeCsv(normalize(event.ip)),
        escapeCsv(event.correlationIds.join(";")),
      ].join(","),
    );
  }

  return rows.join("\n");
}
