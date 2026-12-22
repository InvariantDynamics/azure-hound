import type { CloudflareAccessApp, ProviderFinding, SecurityEvidenceEvent } from "@threat-hound/contracts";

export interface CloudflareAccessPolicy {
  readonly id: string;
  readonly accountId?: string | null;
  readonly zoneId?: string | null;
  readonly appId?: string | null;
  readonly decision?: string;
  readonly name?: string;
  readonly raw?: Record<string, unknown>;
}

export interface EvaluateCloudflareAccessPostureInput {
  readonly accountId: string | null;
  readonly zoneId: string | null;
  readonly resourceExternalId: string;
  readonly accessApps: readonly CloudflareAccessApp[];
  readonly accessPolicies: readonly CloudflareAccessPolicy[];
  readonly observedAt?: string;
}

const INSECURE_ACCESS_SESSION_HOURS = 24;

function parseSessionDurationHours(value: string): number | null {
  const normalized = value.trim().toLowerCase();
  const match = /^(\d+)(m|h|d)$/.exec(normalized);
  if (!match) {
    return null;
  }

  const amount = Number(match[1]);
  const unit = match[2];

  if (unit === "m") {
    return amount / 60;
  }
  if (unit === "h") {
    return amount;
  }

  return amount * 24;
}

function makeEvidence(
  findingKey: string,
  severity: ProviderFinding["severity"],
  occurredAt: string,
  resourceExternalId: string,
  domain: string | null,
  raw: Record<string, unknown>,
): SecurityEvidenceEvent {
  return {
    provider: "cloudflare",
    source: "cloudflare-access-posture",
    eventType: findingKey,
    occurredAt,
    subject: {
      kind: "cloudflare-resource",
      externalId: resourceExternalId,
    },
    actor: null,
    target: null,
    ip: null,
    domain,
    url: null,
    resourceExternalId,
    correlationIds: [],
    severity,
    raw,
  };
}

function makeFinding(args: {
  resourceExternalId: string;
  findingKey: string;
  title: string;
  severity: ProviderFinding["severity"];
  occurredAt: string;
  domain: string | null;
  raw: Record<string, unknown>;
}): ProviderFinding {
  const { resourceExternalId, findingKey, title, severity, occurredAt, domain, raw } = args;

  return {
    provider: "cloudflare",
    resourceExternalId,
    findingKey,
    title,
    severity,
    status: "open",
    evidence: [makeEvidence(findingKey, severity, occurredAt, resourceExternalId, domain, raw)],
    remediation: null,
  };
}

export function evaluateCloudflareAccessPosture(input: EvaluateCloudflareAccessPostureInput): ProviderFinding[] {
  const observedAt = input.observedAt ?? new Date().toISOString();
  const findings: ProviderFinding[] = [];
  const { accessApps, accessPolicies, resourceExternalId } = input;

  if (accessApps.length === 0 || accessPolicies.length === 0) {
    findings.push(
      makeFinding({
        resourceExternalId,
        findingKey: "cloudflare.access.missing-policy",
        title: "Missing Access policy coverage",
        severity: "High",
        occurredAt: observedAt,
        domain: null,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          accessAppCount: accessApps.length,
          accessPolicyCount: accessPolicies.length,
        },
      }),
    );
  }

  const bypassPolicies = accessPolicies.filter((policy) => (policy.decision ?? "").toLowerCase() === "bypass");
  if (bypassPolicies.length > 0) {
    findings.push(
      makeFinding({
        resourceExternalId,
        findingKey: "cloudflare.access.bypass-rule",
        title: "Access policy contains bypass rule",
        severity: "Critical",
        occurredAt: observedAt,
        domain: null,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          bypassPolicies: bypassPolicies.map((policy) => ({
            id: policy.id,
            appId: policy.appId ?? null,
            name: policy.name ?? null,
          })),
        },
      }),
    );
  }

  const insecureApps = accessApps.filter((app) => {
    const hours = parseSessionDurationHours(app.sessionDuration);
    return hours === null || hours > INSECURE_ACCESS_SESSION_HOURS;
  });

  if (insecureApps.length > 0) {
    findings.push(
      makeFinding({
        resourceExternalId,
        findingKey: "cloudflare.access.insecure-session-settings",
        title: "Insecure Access session settings",
        severity: "Medium",
        occurredAt: observedAt,
        domain: insecureApps[0].domain,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          insecureApps: insecureApps.map((app) => ({
            id: app.id,
            name: app.name,
            domain: app.domain,
            sessionDuration: app.sessionDuration,
          })),
        },
      }),
    );
  }

  return findings;
}
