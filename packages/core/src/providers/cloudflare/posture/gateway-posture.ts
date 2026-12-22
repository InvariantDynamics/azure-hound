import type { ProviderFinding, SecurityEvidenceEvent } from "@threat-hound/contracts";

export interface CloudflareGatewayPolicy {
  readonly id: string;
  readonly type: string;
  readonly enabled?: boolean;
  readonly action?: string;
  readonly name?: string;
  readonly raw?: Record<string, unknown>;
}

export interface EvaluateCloudflareGatewayPostureInput {
  readonly accountId: string | null;
  readonly zoneId: string | null;
  readonly resourceExternalId: string;
  readonly gatewayPolicies: readonly CloudflareGatewayPolicy[];
  readonly observedAt?: string;
}

function makeEvidence(
  findingKey: string,
  severity: ProviderFinding["severity"],
  occurredAt: string,
  resourceExternalId: string,
  raw: Record<string, unknown>,
): SecurityEvidenceEvent {
  return {
    provider: "cloudflare",
    source: "cloudflare-gateway-posture",
    eventType: findingKey,
    occurredAt,
    subject: {
      kind: "cloudflare-resource",
      externalId: resourceExternalId,
    },
    actor: null,
    target: null,
    ip: null,
    domain: null,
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
  raw: Record<string, unknown>;
}): ProviderFinding {
  const { resourceExternalId, findingKey, title, severity, occurredAt, raw } = args;

  return {
    provider: "cloudflare",
    resourceExternalId,
    findingKey,
    title,
    severity,
    status: "open",
    evidence: [makeEvidence(findingKey, severity, occurredAt, resourceExternalId, raw)],
    remediation: null,
  };
}

export function evaluateCloudflareGatewayPosture(input: EvaluateCloudflareGatewayPostureInput): ProviderFinding[] {
  const observedAt = input.observedAt ?? new Date().toISOString();
  const findings: ProviderFinding[] = [];
  const { gatewayPolicies, resourceExternalId } = input;

  const enabledDnsPolicies = gatewayPolicies.filter(
    (policy) => policy.type.toLowerCase() === "dns" && policy.enabled !== false,
  );
  if (enabledDnsPolicies.length === 0) {
    findings.push(
      makeFinding({
        resourceExternalId,
        findingKey: "cloudflare.gateway.missing-dns-policy",
        title: "Missing Gateway DNS policy",
        severity: "High",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          policyCount: gatewayPolicies.length,
        },
      }),
    );
  }

  const enabledHttpPolicies = gatewayPolicies.filter(
    (policy) => policy.type.toLowerCase() === "http" && policy.enabled !== false,
  );
  if (enabledHttpPolicies.length === 0) {
    findings.push(
      makeFinding({
        resourceExternalId,
        findingKey: "cloudflare.gateway.missing-http-policy",
        title: "Missing Gateway HTTP policy",
        severity: "High",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          policyCount: gatewayPolicies.length,
        },
      }),
    );
  }

  const insecureNetworkPolicies = gatewayPolicies.filter((policy) => {
    if (policy.type.toLowerCase() !== "network" || policy.enabled === false) {
      return false;
    }

    const action = (policy.action ?? "").toLowerCase();
    return action === "allow" || action === "bypass";
  });

  if (insecureNetworkPolicies.length > 0) {
    findings.push(
      makeFinding({
        resourceExternalId,
        findingKey: "cloudflare.gateway.insecure-network-rule",
        title: "Insecure Gateway network rule",
        severity: "Critical",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          insecureNetworkPolicies: insecureNetworkPolicies.map((policy) => ({
            id: policy.id,
            name: policy.name ?? null,
            action: policy.action ?? null,
          })),
        },
      }),
    );
  }

  return findings;
}
