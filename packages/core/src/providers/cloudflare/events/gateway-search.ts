import type { CloudflareGatewayEventFilter, SecurityEvidenceEvent } from "@threat-hound/contracts";

import type { CloudflareClient } from "../client.js";

type CloudflareGatewayApiEvent = Record<string, unknown>;

export interface SearchCloudflareGatewayEventsInput {
  readonly client: CloudflareClient;
  readonly accountId: string;
  readonly filter?: CloudflareGatewayEventFilter;
}

export async function searchCloudflareGatewayEvents(
  input: SearchCloudflareGatewayEventsInput,
): Promise<SecurityEvidenceEvent[]> {
  const { client, accountId, filter } = input;
  const path = buildGatewayEventsPath(accountId, filter);
  const records = await client.listAll<CloudflareGatewayApiEvent>(path);

  const normalized = records.flatMap((record) => {
    const event = normalizeGatewayEvent(record, accountId, filter?.zoneId ?? null);
    return event === null ? [] : [event];
  });

  const filtered = applyGatewayFilters(normalized, filter);
  const limit = toPositiveLimit(filter?.limit);

  return limit === null ? filtered : filtered.slice(0, limit);
}

function buildGatewayEventsPath(accountId: string, filter?: CloudflareGatewayEventFilter): string {
  const params = new URLSearchParams();

  if (isNonEmptyString(filter?.zoneId)) {
    params.set("zone_id", filter.zoneId);
  }
  if (isNonEmptyString(filter?.userEmail)) {
    params.set("user_email", filter.userEmail);
  }
  if (isNonEmptyString(filter?.domain)) {
    params.set("domain", filter.domain);
  }
  if (isNonEmptyString(filter?.ip)) {
    params.set("ip", filter.ip);
  }
  if (isNonEmptyString(filter?.action)) {
    params.set("action", filter.action);
  }
  if (isNonEmptyString(filter?.occurredAfter)) {
    params.set("occurred_after", filter.occurredAfter);
  }
  if (isNonEmptyString(filter?.occurredBefore)) {
    params.set("occurred_before", filter.occurredBefore);
  }

  const query = params.toString();
  const basePath = `/accounts/${accountId}/gateway/events`;

  return query.length === 0 ? basePath : `${basePath}?${query}`;
}

function normalizeGatewayEvent(
  raw: CloudflareGatewayApiEvent,
  accountId: string,
  fallbackZoneId: string | null,
): SecurityEvidenceEvent | null {
  if (!isRecord(raw)) {
    return null;
  }

  const occurredAt = toOccurredAt(raw);
  const userEmail = firstString(raw, ["user_email", "userEmail", "email"]);
  const domain = firstString(raw, ["domain", "host", "query_name", "queryName"]);
  const ip = firstString(raw, ["ip", "client_ip", "clientIp", "source_ip", "sourceIp"]);
  const action = firstString(raw, ["action", "decision"]) ?? "unknown";
  const zoneId = firstString(raw, ["zone_id", "zoneId"]) ?? fallbackZoneId;
  const category = firstString(raw, ["category", "traffic_type", "trafficType"]);
  const eventType = firstString(raw, ["event_type", "eventType", "type"]) ?? category ?? "gateway";
  const policyId = firstString(raw, ["policy_id", "policyId"]);
  const ruleId = firstString(raw, ["rule_id", "ruleId"]);
  const queryType = firstString(raw, ["query_type", "queryType"]);
  const rayId = firstString(raw, ["ray_id", "rayId"]);

  const resourceExternalId = zoneId ?? accountId;
  const normalizedAction = action.toLowerCase();

  return {
    provider: "cloudflare",
    source: "cloudflare-gateway-search",
    eventType: eventType.toLowerCase(),
    occurredAt,
    subject: {
      kind: "cloudflare-resource",
      externalId: resourceExternalId,
      resourceType: zoneId === null ? "cloudflare/account" : "cloudflare/zone",
      metadata: {
        action,
        policyId,
        ruleId,
        userEmail,
        category,
        queryType,
      },
    },
    actor: userEmail === null ? null : { kind: "user", externalId: userEmail, name: userEmail },
    target: domain === null ? null : { kind: "domain", externalId: domain, name: domain },
    ip,
    domain,
    url: null,
    resourceExternalId,
    correlationIds: compact([rayId, policyId, ruleId]),
    severity: mapSeverityFromAction(normalizedAction),
    raw,
  };
}

function applyGatewayFilters(
  events: readonly SecurityEvidenceEvent[],
  filter?: CloudflareGatewayEventFilter,
): SecurityEvidenceEvent[] {
  if (filter === undefined) {
    return [...events];
  }

  const normalizedUser = normalizeText(filter.userEmail);
  const normalizedDomain = normalizeText(filter.domain);
  const normalizedIp = normalizeText(filter.ip);
  const normalizedAction = normalizeText(filter.action);
  const occurredAfterMs = parseDateToMs(filter.occurredAfter);
  const occurredBeforeMs = parseDateToMs(filter.occurredBefore);

  return events.filter((event) => {
    if (normalizedUser !== null) {
      const actorEmail = normalizeText(readEventUserEmail(event));
      if (actorEmail !== normalizedUser) {
        return false;
      }
    }

    if (normalizedDomain !== null) {
      const eventDomain = normalizeText(event.domain);
      if (eventDomain !== normalizedDomain) {
        return false;
      }
    }

    if (normalizedIp !== null) {
      const eventIp = normalizeText(event.ip);
      if (eventIp !== normalizedIp) {
        return false;
      }
    }

    if (normalizedAction !== null) {
      const eventAction = normalizeText(readEventAction(event));
      if (eventAction !== normalizedAction) {
        return false;
      }
    }

    if (occurredAfterMs !== null || occurredBeforeMs !== null) {
      const eventMs = parseDateToMs(event.occurredAt);
      if (eventMs === null) {
        return false;
      }

      if (occurredAfterMs !== null && eventMs < occurredAfterMs) {
        return false;
      }

      if (occurredBeforeMs !== null && eventMs > occurredBeforeMs) {
        return false;
      }
    }

    return true;
  });
}

function readEventUserEmail(event: SecurityEvidenceEvent): string | null {
  if (event.actor !== null && typeof event.actor !== "string") {
    const actorExternalId = normalizeText(event.actor.externalId);
    if (actorExternalId !== null) {
      return actorExternalId;
    }

    const actorName = normalizeText(event.actor.name);
    if (actorName !== null) {
      return actorName;
    }
  }

  if (event.subject !== null && typeof event.subject !== "string") {
    const metadata = event.subject.metadata;
    if (isRecord(metadata)) {
      const userEmail = firstString(metadata, ["userEmail", "user_email"]);
      if (userEmail !== null) {
        return userEmail;
      }
    }
  }

  return null;
}

function readEventAction(event: SecurityEvidenceEvent): string | null {
  if (event.subject !== null && typeof event.subject !== "string" && isRecord(event.subject.metadata)) {
    return firstString(event.subject.metadata, ["action"]);
  }

  return null;
}

function mapSeverityFromAction(action: string): SecurityEvidenceEvent["severity"] {
  if (action === "block") {
    return "High";
  }
  if (action === "allow") {
    return "Low";
  }
  if (action.includes("challenge")) {
    return "Medium";
  }

  return "Informational";
}

function toOccurredAt(raw: Record<string, unknown>): string {
  const rawTimestamp =
    raw["occurred_at"] ??
    raw["occurredAt"] ??
    raw["timestamp"] ??
    raw["ts"] ??
    raw["datetime"] ??
    raw["Datetime"];

  const fromEpoch = toIsoFromEpoch(rawTimestamp);
  if (fromEpoch !== null) {
    return fromEpoch;
  }

  if (typeof rawTimestamp === "string") {
    const parsed = Date.parse(rawTimestamp);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }

  return "1970-01-01T00:00:00.000Z";
}

function toIsoFromEpoch(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  const absolute = Math.abs(value);
  const milliseconds =
    absolute >= 1_000_000_000_000_000 ? Math.floor(value / 1_000_000) : absolute >= 1_000_000_000_000 ? value : value * 1000;
  const date = new Date(milliseconds);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toPositiveLimit(value: number | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  const rounded = Math.floor(value);
  return rounded > 0 ? rounded : null;
}

function parseDateToMs(value: string | undefined): number | null {
  if (!isNonEmptyString(value)) {
    return null;
  }

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstString(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }

  return null;
}

function normalizeText(value: string | null | undefined): string | null {
  if (!isNonEmptyString(value)) {
    return null;
  }

  return value.trim().toLowerCase();
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function compact(values: readonly (string | null)[]): string[] {
  return values.filter((value): value is string => isNonEmptyString(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
