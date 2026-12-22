import type { SecurityEvidenceEvent } from "@threat-hound/contracts";

type CloudflareLogpushEventKind = "http" | "dns" | "firewall";

export interface CloudflareLogpushEvent extends SecurityEvidenceEvent {
  provider: "cloudflare";
  eventType: CloudflareLogpushEventKind;
}

export type CloudflareLogpushParseIssueReason = "empty-line" | "malformed-json" | "unsupported-shape";

export interface CloudflareLogpushParseIssue {
  lineNumber: number;
  reason: CloudflareLogpushParseIssueReason;
  line: string;
}

export interface CloudflareLogpushParseResult {
  events: CloudflareLogpushEvent[];
  issues: CloudflareLogpushParseIssue[];
}

export function parseCloudflareLogpushLines(input: string): CloudflareLogpushParseResult {
  const lines = input.split(/\r?\n/);
  const events: CloudflareLogpushEvent[] = [];
  const issues: CloudflareLogpushParseIssue[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const lineNumber = index + 1;
    const line = lines[index];
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      issues.push({ lineNumber, reason: "empty-line", line });
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      issues.push({ lineNumber, reason: "malformed-json", line });
      continue;
    }

    if (!isRecord(parsed)) {
      issues.push({ lineNumber, reason: "unsupported-shape", line });
      continue;
    }

    const event = normalizeCloudflareLogpushEvent(parsed);
    if (event === null) {
      issues.push({ lineNumber, reason: "unsupported-shape", line });
      continue;
    }

    events.push(event);
  }

  return { events, issues };
}

function normalizeCloudflareLogpushEvent(raw: Record<string, unknown>): CloudflareLogpushEvent | null {
  if (isDnsRecord(raw)) {
    return normalizeDnsEvent(raw);
  }

  if (isFirewallRecord(raw)) {
    return normalizeFirewallEvent(raw);
  }

  if (isHttpRecord(raw)) {
    return normalizeHttpEvent(raw);
  }

  return null;
}

function normalizeHttpEvent(raw: Record<string, unknown>): CloudflareLogpushEvent {
  const occurredAt = toOccurredAt(raw);
  const rayId = getString(raw, "RayID") ?? getString(raw, "rayId");
  const zoneId = getString(raw, "ZoneID") ?? getString(raw, "zoneId");
  const accountId = getString(raw, "AccountID") ?? getString(raw, "accountId");
  const host = getString(raw, "ClientRequestHost") ?? getString(raw, "Host");
  const path = getString(raw, "ClientRequestPath") ?? getString(raw, "ClientRequestURI");
  const query = getString(raw, "ClientRequestQuery");
  const method = getString(raw, "ClientRequestMethod") ?? "UNKNOWN";
  const responseStatus = toOptionalNumber(raw["EdgeResponseStatus"]);
  const url = host === null ? null : buildUrl(host, path, query);

  const severity =
    responseStatus !== null && responseStatus >= 500
      ? "Medium"
      : responseStatus !== null && responseStatus >= 400
        ? "Low"
        : "Informational";

  return {
    provider: "cloudflare",
    source: "cloudflare-logpush",
    eventType: "http",
    occurredAt,
    subject: {
      kind: "http-request",
      externalId: rayId ?? zoneId ?? accountId ?? "unknown-http-event",
      resourceType: "cloudflare/http-request",
      metadata: {
        method,
        status: responseStatus,
      },
    },
    actor: null,
    target: {
      kind: "zone",
      externalId: zoneId ?? accountId ?? "unknown-zone",
      name: host ?? undefined,
      resourceType: "cloudflare/zone",
    },
    ip: getString(raw, "ClientIP"),
    domain: host,
    url,
    resourceExternalId: zoneId ?? accountId ?? rayId ?? "unknown-http-resource",
    correlationIds: compact([rayId, getString(raw, "RequestID")]),
    severity,
    raw,
  };
}

function normalizeDnsEvent(raw: Record<string, unknown>): CloudflareLogpushEvent {
  const occurredAt = toOccurredAt(raw);
  const queryName = getString(raw, "QueryName") ?? getString(raw, "queryName");
  const queryType = getString(raw, "QueryTypeName") ?? getString(raw, "QueryType") ?? "UNKNOWN";
  const responseCode = getString(raw, "ResponseCode") ?? getString(raw, "RCode") ?? "UNKNOWN";
  const zoneId = getString(raw, "ZoneID") ?? getString(raw, "zoneId");
  const accountId = getString(raw, "AccountID") ?? getString(raw, "accountId");
  const rayId = getString(raw, "RayID") ?? getString(raw, "rayId");
  const normalizedCode = responseCode.toUpperCase();
  const severity = normalizedCode === "NOERROR" || normalizedCode === "0" ? "Informational" : "Medium";

  return {
    provider: "cloudflare",
    source: "cloudflare-logpush",
    eventType: "dns",
    occurredAt,
    subject: {
      kind: "dns-query",
      externalId: rayId ?? queryName ?? zoneId ?? accountId ?? "unknown-dns-event",
      resourceType: "cloudflare/dns-query",
      metadata: {
        queryType,
        responseCode,
      },
    },
    actor: null,
    target: {
      kind: "zone",
      externalId: zoneId ?? accountId ?? "unknown-zone",
      resourceType: "cloudflare/zone",
    },
    ip: getString(raw, "ClientIP") ?? getString(raw, "SourceIP"),
    domain: queryName,
    url: null,
    resourceExternalId: zoneId ?? accountId ?? queryName ?? "unknown-dns-resource",
    correlationIds: compact([rayId, getString(raw, "RequestID")]),
    severity,
    raw,
  };
}

function normalizeFirewallEvent(raw: Record<string, unknown>): CloudflareLogpushEvent {
  const occurredAt = toOccurredAt(raw);
  const action =
    getString(raw, "Action") ??
    getString(raw, "WAFAction") ??
    firstString(raw, "FirewallMatchesActions") ??
    "unknown";
  const zoneId = getString(raw, "ZoneID") ?? getString(raw, "zoneId");
  const accountId = getString(raw, "AccountID") ?? getString(raw, "accountId");
  const rayId = getString(raw, "RayID") ?? getString(raw, "rayId");
  const host = getString(raw, "ClientRequestHost") ?? getString(raw, "Host");
  const path = getString(raw, "ClientRequestPath") ?? getString(raw, "ClientRequestURI");
  const ruleId = getString(raw, "RuleID") ?? getString(raw, "WAFRuleID") ?? getString(raw, "FirewallRuleID");
  const normalizedAction = action.toLowerCase();

  const severity =
    normalizedAction === "block"
      ? "High"
      : normalizedAction.includes("challenge")
        ? "Medium"
        : normalizedAction === "allow"
          ? "Low"
          : "Informational";

  return {
    provider: "cloudflare",
    source: "cloudflare-logpush",
    eventType: "firewall",
    occurredAt,
    subject: {
      kind: "firewall-event",
      externalId: rayId ?? ruleId ?? zoneId ?? accountId ?? "unknown-firewall-event",
      resourceType: "cloudflare/firewall-event",
      metadata: {
        action,
        ruleId,
      },
    },
    actor: null,
    target: {
      kind: "zone",
      externalId: zoneId ?? accountId ?? "unknown-zone",
      name: host ?? undefined,
      resourceType: "cloudflare/zone",
    },
    ip: getString(raw, "ClientIP") ?? getString(raw, "SourceIP"),
    domain: host,
    url: host === null ? null : buildUrl(host, path, null),
    resourceExternalId: zoneId ?? accountId ?? ruleId ?? "unknown-firewall-resource",
    correlationIds: compact([rayId, ruleId]),
    severity,
    raw,
  };
}

function isHttpRecord(raw: Record<string, unknown>): boolean {
  return hasAnyKey(raw, ["ClientRequestMethod", "ClientRequestURI", "ClientRequestPath", "EdgeResponseStatus"]);
}

function isDnsRecord(raw: Record<string, unknown>): boolean {
  return hasAnyKey(raw, ["QueryName", "QueryType", "QueryTypeName", "ResponseCode", "RCode"]);
}

function isFirewallRecord(raw: Record<string, unknown>): boolean {
  return hasAnyKey(raw, ["Action", "WAFAction", "FirewallMatchesActions", "RuleID", "WAFRuleID", "FirewallRuleID"]);
}

function hasAnyKey(raw: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.some((key) => key in raw);
}

function buildUrl(host: string, path: string | null, query: string | null): string {
  const normalizedPath = path === null || path.length === 0 ? "/" : path.startsWith("/") ? path : `/${path}`;
  const queryPart = query === null || query.length === 0 ? "" : query.startsWith("?") ? query : `?${query}`;
  return `https://${host}${normalizedPath}${queryPart}`;
}

function toOccurredAt(raw: Record<string, unknown>): string {
  const rawTimestamp =
    raw["EdgeStartTimestamp"] ?? raw["Datetime"] ?? raw["Timestamp"] ?? raw["OccurredAt"] ?? raw["ts"];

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

function getString(raw: Record<string, unknown>, key: string): string | null {
  const value = raw[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function firstString(raw: Record<string, unknown>, key: string): string | null {
  const value = raw[key];
  if (!Array.isArray(value)) {
    return null;
  }

  const first = value.find((entry) => typeof entry === "string" && entry.trim().length > 0);
  return typeof first === "string" ? first : null;
}

function toOptionalNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function compact(values: Array<string | null>): string[] {
  return values.filter((value): value is string => value !== null);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
