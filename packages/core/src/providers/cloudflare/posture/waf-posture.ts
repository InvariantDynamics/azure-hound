import type { CloudflareWafRule, ProviderFinding, SecurityEvidenceEvent } from "@threat-hound/contracts";

export interface CloudflareWafRuleSet {
  readonly id: string;
  readonly name?: string;
  readonly version: string;
  readonly latestVersion?: string;
  readonly defaultAction?: string;
  readonly raw?: Record<string, unknown>;
}

export interface EvaluateCloudflareWafPostureInput {
  readonly accountId: string | null;
  readonly zoneId: string;
  readonly zoneName?: string;
  readonly resourceExternalId: string;
  readonly wafEnabled: boolean;
  readonly customRules: readonly CloudflareWafRule[];
  readonly ruleSets: readonly CloudflareWafRuleSet[];
  readonly defaultAction: string | null;
  readonly observedAt?: string;
}

const INSECURE_WAF_DEFAULT_ACTIONS = new Set(["allow", "log", "bypass", "skip", "simulate"]);

function makeEvidence(
  findingKey: string,
  severity: ProviderFinding["severity"],
  occurredAt: string,
  resourceExternalId: string,
  raw: Record<string, unknown>,
): SecurityEvidenceEvent {
  return {
    provider: "cloudflare",
    source: "cloudflare-waf-posture",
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

export function evaluateCloudflareWafPosture(input: EvaluateCloudflareWafPostureInput): ProviderFinding[] {
  const observedAt = input.observedAt ?? new Date().toISOString();
  const findings: ProviderFinding[] = [];

  const enabledCustomRules = input.customRules.filter((rule) => rule.enabled !== false);
  const normalizedDefaultAction = (input.defaultAction ?? "").trim().toLowerCase();
  const outdatedRuleSets = input.ruleSets.filter(
    (ruleSet) => ruleSet.latestVersion !== undefined && ruleSet.version !== ruleSet.latestVersion,
  );

  if (!input.wafEnabled) {
    findings.push(
      makeFinding({
        resourceExternalId: input.resourceExternalId,
        findingKey: "cloudflare.waf.disabled-zone",
        title: "WAF is disabled for zone",
        severity: "Critical",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          zoneName: input.zoneName ?? null,
          wafEnabled: input.wafEnabled,
        },
      }),
    );
  }

  if (enabledCustomRules.length === 0) {
    findings.push(
      makeFinding({
        resourceExternalId: input.resourceExternalId,
        findingKey: "cloudflare.waf.missing-custom-rules",
        title: "No enabled custom WAF rules",
        severity: "High",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          zoneName: input.zoneName ?? null,
          customRuleCount: input.customRules.length,
          enabledCustomRuleCount: enabledCustomRules.length,
        },
      }),
    );
  }

  if (outdatedRuleSets.length > 0) {
    findings.push(
      makeFinding({
        resourceExternalId: input.resourceExternalId,
        findingKey: "cloudflare.waf.outdated-rulesets",
        title: "Outdated Cloudflare WAF rulesets detected",
        severity: "Medium",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          zoneName: input.zoneName ?? null,
          outdatedRuleSets: outdatedRuleSets.map((ruleSet) => ({
            id: ruleSet.id,
            name: ruleSet.name ?? null,
            version: ruleSet.version,
            latestVersion: ruleSet.latestVersion ?? null,
          })),
        },
      }),
    );
  }

  if (INSECURE_WAF_DEFAULT_ACTIONS.has(normalizedDefaultAction)) {
    findings.push(
      makeFinding({
        resourceExternalId: input.resourceExternalId,
        findingKey: "cloudflare.waf.insecure-default-action",
        title: "Insecure WAF default action",
        severity: "High",
        occurredAt: observedAt,
        raw: {
          accountId: input.accountId,
          zoneId: input.zoneId,
          zoneName: input.zoneName ?? null,
          defaultAction: input.defaultAction,
        },
      }),
    );
  }

  return findings;
}
