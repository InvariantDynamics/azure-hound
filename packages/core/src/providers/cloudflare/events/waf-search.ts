import type { CloudflareWafEventFilter, SecurityEvidenceEvent } from "@threat-hound/contracts";
import type { CloudflareClient } from "../client.js";

type CloudflareApiWafEvent = Record<string, unknown>;

const DEFAULT_LIMIT = 100;

export interface SearchCloudflareWafEventsOptions {
  readonly limit?: number;
}

export async function searchCloudflareWafEvents(
  client: CloudflareClient,
  filter: CloudflareWafEventFilter = {},
  options: SearchCloudflareWafEventsOptions = {},
): Promise<SecurityEvidenceEvent[]> {
  const path = buildCloudflareWafSearchPath(filter);
  const rows = await client.listAll<CloudflareApiWafEvent>(path);
  const events = rows
    .map((row) => normalizeCloudflareWafEvent(row, filter.zoneId ?? null))
    .filter((event): event is SecurityEvidenceEvent => event !== null);

  const sorted = events.sort((left, right) => right.occurredAt.localeCompare(left.occurredAt));
  const cappedLimit = options.limit ?? filter.limit ?? DEFAULT_LIMIT;
  return sorted.slice(0, Math.max(0, cappedLimit));
}

export function buildCloudflareWafSearchPath(filter: CloudflareWafEventFilter): string {
  const path =
    typeof filter.zoneId === "string" && filter.zoneId.trim().length > 0
      ? `/zones/${filter.zoneId.trim()}/security/events`
      : "/security/events";

  const params = new URLSearchParams();
  if (isNonEmptyString(filter.ip)) {
    params.set("ip", filter.ip.trim());
  }
  if (isNonEmptyString(filter.ruleId)) {
    params.set("rule_id", filter.ruleId.trim());
  }
  if (isNonEmptyString(filter.action)) {
    params.set("action", filter.action.trim());
  }
  if (isNonEmptyString(filter.occurredAfter)) {
    params.set("occurred_after", filter.occurredAfter.trim());
  }
  if (isNonEmptyString(filter.occurredBefore)) {
    params.set("occurred_before", filter.occurredBefore.trim());
  }

  const query = params.toString();
  return query.length === 0 ? path : `${path}?${query}`;
}

function normalizeCloudflareWafEvent(raw: CloudflareApiWafEvent, fallbackZoneId: string | null): SecurityEvidenceEvent | null {
  if (!isRecord(raw)) {
    return null;
  }

  const zoneId = getString(raw, "zone_id") ?? getString(raw, "ZoneID") ?? fallbackZoneId;
  if (!isNonEmptyString(zoneId)) {
    return null;
  }

  const action = getString(raw, "action") ?? getString(raw, "Action");
  if (!isNonEmptyString(action)) {
    return null;
  }
  const ruleId = getString(raw, "rule_id") ?? getString(raw, "RuleID");
  const rayId = getString(raw, "ray_id") ?? getString(raw, "RayID");
  const occurredAt = toOccurredAt(raw);
  const host = getString(raw, "host") ?? getString(raw, "ClientRequestHost");
  const path = getString(raw, "path") ?? getString(raw, "ClientRequestPath") ?? getString(raw, "ClientRequestURI");

  return {
    provider: "cloudflare",
    source: "cloudflare-waf-search",
    eventType: "firewall",
    occurredAt,
    subject: {
      kind: "firewall-event",
      externalId: rayId ?? ruleId ?? `${zoneId}:${occurredAt}`,
      resourceType: "cloudflare/firewall-event",
      metadata: {
        action,
        ruleId,
      },
    },
    actor: null,
    target: {
      kind: "zone",
      externalId: zoneId,
      name: host ?? undefined,
      resourceType: "cloudflare/zone",
    },
    ip: getString(raw, "ip") ?? getString(raw, "client_ip") ?? getString(raw, "ClientIP") ?? null,
    domain: host,
    url: host === null ? null : toUrl(host, path),
    resourceExternalId: zoneId,
    correlationIds: compact([rayId, ruleId]),
    severity: toSeverity(action),
    raw,
  };
}

function toOccurredAt(raw: Record<string, unknown>): string {
  const value = raw["occurred_at"] ?? raw["datetime"] ?? raw["timestamp"] ?? raw["EdgeStartTimestamp"];
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value >= 1_000_000_000_000 ? value : value * 1000;
    return new Date(ms).toISOString();
  }

  return new Date(0).toISOString();
}

function toSeverity(action: string): SecurityEvidenceEvent["severity"] {
  const normalized = action.toLowerCase();
  if (normalized === "block") {
    return "High";
  }
  if (normalized.includes("challenge")) {
    return "Medium";
  }
  if (normalized === "allow") {
    return "Low";
  }
  return "Informational";
}

function toUrl(host: string, path: string | null): string {
  const normalizedPath = path === null || path.length === 0 ? "/" : path.startsWith("/") ? path : `/${path}`;
  return `https://${host}${normalizedPath}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(raw: Record<string, unknown>, key: string): string | null {
  const value = raw[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function isNonEmptyString(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function compact(values: Array<string | null | undefined>): string[] {
  return values.filter((value): value is string => isNonEmptyString(value));
}
