import { describe, expect, it } from "vitest";

import type {
  CloudflareAccessEvent,
  CloudflareAccessEventFilter,
  CloudflareAccessApp,
  CloudflareAccount,
  CloudflareEventFilter,
  CloudflareGatewayEvent,
  CloudflareGatewayEventFilter,
  CloudflareDnsRecord,
  CloudflareEventKind,
  CloudflareLogpushEvent,
  CloudflareLogpushEventFilter,
  CloudflareLogpushJob,
  CloudflarePostureCheck,
  CloudflarePostureCheckCategory,
  CloudflarePostureFinding,
  CloudflarePostureSummary,
  CloudflareWafEventFilter,
  CloudflareWafRule,
  CloudflareZone,
} from "./cloudflare.js";
import type { CloudflareWafEvent as CloudflareWafEventFromBarrel } from "./index.js";
import type { RemediationRecommendation, SecurityEvidenceEvent } from "./security.js";

type Expect<T extends true> = T;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

describe("cloudflare contracts", () => {
  it("accepts cloudflare event kind assignments", () => {
    const kinds = ["waf", "gateway", "access", "logpush"] as const satisfies readonly CloudflareEventKind[];

    expect(kinds).toHaveLength(4);
  });

  it("accepts cloudflare event filter assignments", () => {
    const filter = {
      kind: "waf",
      accountId: "acct-123",
      zoneId: "zone-123",
      source: "cloudflare-waf-search",
      eventType: "firewall",
      severity: "High",
      resourceExternalId: "zone-123",
      correlationId: "corr-1",
      occurredAfter: "2026-05-08T00:00:00.000Z",
      occurredBefore: "2026-05-09T00:00:00.000Z",
      search: "example.com",
      limit: 50,
    } satisfies CloudflareEventFilter;

    const wafFilter = {
      ...filter,
      kind: "waf",
      ip: "203.0.113.10",
      ruleId: "rule-123",
      action: "block",
    } satisfies CloudflareWafEventFilter;

    const gatewayFilter = {
      kind: "gateway",
      accountId: "acct-123",
      zoneId: "zone-123",
      ip: "203.0.113.11",
      domain: "example.com",
      userEmail: "user@example.com",
      action: "allow",
    } satisfies CloudflareGatewayEventFilter;

    const accessFilter = {
      kind: "access",
      accountId: "acct-123",
      zoneId: "zone-123",
      ip: "203.0.113.12",
      domain: "console.example.com",
      userEmail: "operator@example.com",
      appId: "app-123",
      action: "login",
    } satisfies CloudflareAccessEventFilter;

    const logpushFilter = {
      kind: "logpush",
      accountId: "acct-123",
      zoneId: "zone-123",
      dataset: "firewall_events",
      field: "ClientIP",
      search: "ray-123",
    } satisfies CloudflareLogpushEventFilter;

    type CloudflareEventFilterKeys = Expect<
      Equal<
        keyof CloudflareEventFilter,
        | "kind"
        | "accountId"
        | "zoneId"
        | "source"
        | "eventType"
        | "severity"
        | "resourceExternalId"
        | "correlationId"
        | "occurredAfter"
        | "occurredBefore"
        | "search"
        | "limit"
      >
    >;
    const cloudflareEventFilterKeys: CloudflareEventFilterKeys = true;

    expect(cloudflareEventFilterKeys).toBe(true);
    expect(filter.kind).toBe("waf");
    expect(wafFilter.action).toBe("block");
    expect(gatewayFilter.domain).toBe("example.com");
    expect(accessFilter.appId).toBe("app-123");
    expect(logpushFilter.dataset).toBe("firewall_events");
  });

  it("accepts cloudflare event assignments", () => {
    const wafEvent = {
      kind: "waf",
      provider: "cloudflare",
      source: "cloudflare-waf-search",
      eventType: "firewall",
      occurredAt: "2026-05-08T12:00:00.000Z",
      subject: {
        kind: "zone",
        externalId: "zone-123",
      },
      actor: null,
      target: null,
      ip: "203.0.113.10",
      domain: "example.com",
      url: "https://example.com/login",
      resourceExternalId: "zone-123",
      correlationIds: ["corr-1"],
      severity: "High",
      raw: {},
      accountId: "acct-123",
      zoneId: "zone-123",
      action: "block",
      ruleId: "rule-123",
      ruleName: "Block suspicious traffic",
      clientIp: "203.0.113.10",
      host: "example.com",
      httpMethod: "GET",
      path: "/login",
      rayId: "ray-123",
      country: "US",
    } satisfies CloudflareWafEventFromBarrel;

    const gatewayEvent = {
      kind: "gateway",
      provider: "cloudflare",
      source: "cloudflare-gateway-search",
      eventType: "dns",
      occurredAt: "2026-05-08T12:05:00.000Z",
      subject: {
        kind: "cloudflare-resource",
        externalId: "zone-123",
      },
      actor: null,
      target: null,
      ip: "203.0.113.11",
      domain: "example.com",
      url: null,
      resourceExternalId: "zone-123",
      correlationIds: ["corr-2"],
      severity: "Medium",
      raw: {},
      accountId: "acct-123",
      zoneId: "zone-123",
      action: "allow",
      policyId: "policy-123",
      ruleId: "rule-456",
      userEmail: "user@example.com",
      clientIp: "203.0.113.11",
      category: "dns",
      queryType: "A",
    } satisfies CloudflareGatewayEvent;

    const accessEvent = {
      kind: "access",
      provider: "cloudflare",
      source: "cloudflare-access-search",
      eventType: "login",
      occurredAt: "2026-05-08T12:10:00.000Z",
      subject: {
        kind: "user",
        externalId: "user-123",
      },
      actor: null,
      target: null,
      ip: "203.0.113.12",
      domain: "console.example.com",
      url: null,
      resourceExternalId: "app-123",
      correlationIds: ["corr-3"],
      severity: "Low",
      raw: {},
      accountId: "acct-123",
      zoneId: "zone-123",
      action: "login",
      appId: "app-123",
      appName: "Internal Console",
      userEmail: "operator@example.com",
      identityProviderId: "idp-123",
      clientIp: "203.0.113.12",
      sessionId: "session-123",
    } satisfies CloudflareAccessEvent;

    const logpushEvent = {
      kind: "logpush",
      provider: "cloudflare",
      source: "cloudflare-logpush",
      eventType: "firewall_event",
      occurredAt: "2026-05-08T12:15:00.000Z",
      subject: null,
      actor: null,
      target: null,
      ip: null,
      domain: null,
      url: null,
      resourceExternalId: "zone-123",
      correlationIds: ["corr-4"],
      severity: "Informational",
      raw: {
        line: "{}",
      },
      accountId: "acct-123",
      zoneId: "zone-123",
      dataset: "firewall_events",
      record: {
        ClientIP: "203.0.113.13",
        RayID: "ray-999",
      },
      logTimestamp: "2026-05-08T12:15:00.000Z",
    } satisfies CloudflareLogpushEvent;

    expect(wafEvent.kind).toBe("waf");
    expect(gatewayEvent.policyId).toBe("policy-123");
    expect(accessEvent.appName).toBe("Internal Console");
    expect(logpushEvent.dataset).toBe("firewall_events");
  });

  it("accepts posture category assignments", () => {
    const categories = ["dns", "waf", "access", "gateway", "logging"] as const satisfies readonly CloudflarePostureCheckCategory[];

    expect(categories).toHaveLength(5);
  });

  it("accepts cloudflare posture summary assignments", () => {
    const summary = {
      provider: "cloudflare",
      accountId: "acct-123",
      zoneId: "zone-123",
      category: "dns",
      totalChecks: 8,
      passingChecks: 6,
      failingChecks: 2,
      findingCount: 2,
      observedAt: "2026-05-08T12:00:00.000Z",
      raw: {},
    } satisfies CloudflarePostureSummary;

    expect(summary.category).toBe("dns");
    expect(summary.findingCount).toBe(2);
  });

  it("accepts cloudflare posture check assignments", () => {
    const check = {
      provider: "cloudflare",
      accountId: "acct-123",
      zoneId: "zone-123",
      category: "gateway",
      checkKey: "cloudflare.gateway.missing-http-policy",
      title: "Missing HTTP policy",
      description: "Detect zones without an HTTP policy",
      severity: "High",
      status: "fail",
      observedAt: "2026-05-08T12:00:00.000Z",
      raw: {},
    } satisfies CloudflarePostureCheck;

    expect(check.status).toBe("fail");
    expect(check.severity).toBe("High");
  });

  it("accepts cloudflare posture finding assignments", () => {
    const evidence: SecurityEvidenceEvent = {
      provider: "cloudflare",
      source: "posture-check",
      eventType: "policy-evaluation",
      occurredAt: "2026-05-08T12:00:00.000Z",
      subject: {
        kind: "zone",
        externalId: "zone-123",
      },
      actor: null,
      target: null,
      ip: null,
      domain: "example.com",
      url: null,
      resourceExternalId: "zone-123",
      correlationIds: ["corr-1"],
      severity: "High",
      raw: {},
    };

    const remediation: RemediationRecommendation = {
      summary: "Enable the missing policy",
      validationSteps: ["Review the zone configuration", "Confirm the policy is active"],
    };

    const finding = {
      provider: "cloudflare",
      accountId: "acct-123",
      zoneId: "zone-123",
      category: "access",
      resourceExternalId: "zone-123",
      findingKey: "cloudflare.access.missing-policy",
      title: "Missing Access policy",
      severity: "High",
      status: "open",
      evidence: [evidence],
      remediation,
      observedAt: "2026-05-08T12:00:00.000Z",
      raw: {},
    } satisfies CloudflarePostureFinding;

    type CloudflarePostureFindingKeys = Expect<
      Equal<
        keyof CloudflarePostureFinding,
        | "provider"
        | "accountId"
        | "zoneId"
        | "category"
        | "resourceExternalId"
        | "findingKey"
        | "title"
        | "severity"
        | "status"
        | "evidence"
        | "remediation"
        | "observedAt"
        | "raw"
      >
    >;
    const cloudflarePostureFindingKeys: CloudflarePostureFindingKeys = true;

    expect(cloudflarePostureFindingKeys).toBe(true);
    expect(finding.evidence).toHaveLength(1);
    expect(finding.remediation?.summary).toBe("Enable the missing policy");
  });

  it("accepts cloudflare account assignments", () => {
    const account = {
      id: "acct-123",
      name: "Example Account",
      status: "active",
      type: "enterprise",
      createdOn: "2026-05-08T12:00:00.000Z",
      raw: {},
    } satisfies CloudflareAccount;

    type CloudflareAccountKeys = Expect<
      Equal<keyof CloudflareAccount, "id" | "name" | "status" | "type" | "createdOn" | "raw">
    >;
    const cloudflareAccountKeys: CloudflareAccountKeys = true;

    expect(account.name).toBe("Example Account");
    expect(cloudflareAccountKeys).toBe(true);
  });

  it("accepts cloudflare zone assignments", () => {
    const zone = {
      id: "zone-123",
      accountId: "acct-123",
      name: "example.com",
      status: "active",
      paused: false,
      nameServers: ["ns1.cloudflare.com", "ns2.cloudflare.com"],
      originalNameServers: ["ns1.cloudflare.com", "ns2.cloudflare.com"],
      createdOn: "2026-05-08T12:00:00.000Z",
      modifiedOn: "2026-05-08T12:30:00.000Z",
      raw: {},
    } satisfies CloudflareZone;

    type CloudflareZoneKeys = Expect<
      Equal<
        keyof CloudflareZone,
        | "id"
        | "accountId"
        | "name"
        | "status"
        | "paused"
        | "nameServers"
        | "originalNameServers"
        | "createdOn"
        | "modifiedOn"
        | "raw"
      >
    >;
    const cloudflareZoneKeys: CloudflareZoneKeys = true;

    expect(zone.nameServers).toHaveLength(2);
    expect(cloudflareZoneKeys).toBe(true);
  });

  it("accepts cloudflare dns record assignments", () => {
    const record = {
      id: "record-123",
      zoneId: "zone-123",
      type: "TXT",
      name: "_dmarc.example.com",
      content: "v=DMARC1; p=none",
      ttl: 1,
      proxied: null,
      priority: null,
      comment: "DMARC policy",
      tags: ["security", "dns"],
      raw: {},
    } satisfies CloudflareDnsRecord;

    expect(record.type).toBe("TXT");
    expect(record.tags).toContain("security");
  });

  it("accepts cloudflare access app assignments", () => {
    const app = {
      id: "app-123",
      accountId: "acct-123",
      zoneId: "zone-123",
      name: "Internal Console",
      domain: "console.example.com",
      type: "self_hosted",
      sessionDuration: "24h",
      allowedIdps: ["idp-1"],
      raw: {},
    } satisfies CloudflareAccessApp;

    expect(app.domain).toBe("console.example.com");
    expect(app.allowedIdps).toContain("idp-1");
  });

  it("accepts cloudflare waf rule assignments", () => {
    const filter = {
      expression: 'http.host eq "example.com"',
    } as const;

    const rule = {
      id: "rule-123",
      zoneId: "zone-123",
      name: "Block suspicious traffic",
      description: "Blocks requests matching the rule",
      action: "block",
      enabled: true,
      priority: 10,
      filter,
      raw: {},
    } satisfies CloudflareWafRule;

    expect(rule.enabled).toBe(true);
    expect(filter.expression).toContain("example.com");
  });

  it("accepts cloudflare logpush job assignments", () => {
    const job = {
      id: "job-123",
      accountId: "acct-123",
      zoneId: null,
      name: "Security logs",
      dataset: "firewall_events",
      destinationConf: "s3://example-bucket/logs",
      enabled: true,
      frequency: "high",
      logpullOptions: {
        fields: ["ClientIP", "RayID"],
      },
      raw: {},
    } satisfies CloudflareLogpushJob;

    type CloudflareLogpushJobKeys = Expect<
      Equal<
        keyof CloudflareLogpushJob,
        | "id"
        | "accountId"
        | "zoneId"
        | "name"
        | "dataset"
        | "destinationConf"
        | "enabled"
        | "frequency"
        | "logpullOptions"
        | "raw"
      >
    >;
    const cloudflareLogpushJobKeys: CloudflareLogpushJobKeys = true;

    expect(job.destinationConf).toContain("s3://");
    expect(cloudflareLogpushJobKeys).toBe(true);
  });
});
