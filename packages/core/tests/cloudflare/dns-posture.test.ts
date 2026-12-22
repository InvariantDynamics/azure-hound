import { describe, expect, it } from "vitest";
import type { ProviderResource } from "@threat-hound/contracts";
import { assessCloudflareDnsPosture } from "../../src/providers/cloudflare/posture/dns-posture.js";

describe("CloudflareDnsPosture", () => {
  const zoneId = "zone-123";
  const zoneName = "example.com";
  const accountId = "acct-999";
  const observedAt = "2026-05-09T00:00:00.000Z";

  function makeDnsRecord(args: {
    id: string;
    name: string;
    type: string;
    content: string;
    createdOn?: string;
    modifiedOn?: string;
  }): ProviderResource {
    const raw: Record<string, unknown> = {
      id: args.id,
      zone_id: zoneId,
      zone_name: zoneName,
      name: args.name,
      type: args.type,
      content: args.content,
      ttl: 300,
      proxied: false,
    };

    if (args.createdOn !== undefined) {
      raw.created_on = args.createdOn;
    }
    if (args.modifiedOn !== undefined) {
      raw.modified_on = args.modifiedOn;
    }

    return {
      provider: "cloudflare",
      externalId: args.id,
      tenantId: null,
      accountId: null,
      subscriptionId: null,
      zoneId,
      resourceGroup: null,
      type: "cloudflare/dns-record",
      name: args.name,
      region: null,
      tags: {
        recordType: args.type,
        content: args.content,
        ttl: "300",
        proxied: "false",
      },
      raw,
    };
  }

  function baselineProtectedRecords(): ProviderResource[] {
    return [
      makeDnsRecord({
        id: "spf-1",
        name: zoneName,
        type: "TXT",
        content: "v=spf1 include:_spf.example.net ~all",
      }),
      makeDnsRecord({
        id: "dmarc-1",
        name: `_dmarc.${zoneName}`,
        type: "TXT",
        content: "v=DMARC1; p=quarantine",
      }),
      makeDnsRecord({
        id: "dkim-1",
        name: `selector1._domainkey.${zoneName}`,
        type: "CNAME",
        content: "selector1.example._domainkey.mailhost.net",
      }),
    ];
  }

  it("creates a High missing-SPF finding", () => {
    const records = baselineProtectedRecords().filter((record) => record.externalId !== "spf-1");

    const findings = assessCloudflareDnsPosture({
      zoneId,
      zoneName,
      accountId,
      observedAt,
      records,
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.dns.missing-spf");

    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("High");
    expect(finding?.status).toBe("open");
    expect(finding?.resourceExternalId).toBe(zoneId);
    expect(finding?.evidence[0]?.resourceExternalId).toBe(zoneId);
  });

  it("creates a High missing-DMARC finding", () => {
    const records = baselineProtectedRecords().filter((record) => record.externalId !== "dmarc-1");

    const findings = assessCloudflareDnsPosture({
      zoneId,
      zoneName,
      observedAt,
      records,
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.dns.missing-dmarc");

    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("High");
    expect(finding?.status).toBe("open");
    expect(finding?.resourceExternalId).toBe(zoneId);
  });

  it("creates a Medium missing-DKIM finding", () => {
    const records = baselineProtectedRecords().filter((record) => record.externalId !== "dkim-1");

    const findings = assessCloudflareDnsPosture({
      zoneId,
      zoneName,
      observedAt,
      records,
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.dns.missing-dkim");

    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("Medium");
    expect(finding?.status).toBe("open");
    expect(finding?.resourceExternalId).toBe(zoneId);
  });

  it("creates wildcard-record findings with stable record-scoped keys", () => {
    const records = [
      ...baselineProtectedRecords(),
      makeDnsRecord({
        id: "wild-1",
        name: `*.${zoneName}`,
        type: "A",
        content: "192.0.2.44",
      }),
    ];

    const findings = assessCloudflareDnsPosture({
      zoneId,
      zoneName,
      observedAt,
      records,
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.dns.wildcard-record:wild-1");

    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("Medium");
    expect(finding?.status).toBe("open");
    expect(finding?.resourceExternalId).toBe("wild-1");
    expect(finding?.evidence[0]?.resourceExternalId).toBe("wild-1");
  });

  it("creates stale-record findings for records older than threshold", () => {
    const records = [
      ...baselineProtectedRecords(),
      makeDnsRecord({
        id: "stale-1",
        name: `old.${zoneName}`,
        type: "A",
        content: "198.51.100.10",
        modifiedOn: "2025-01-01T00:00:00.000Z",
      }),
    ];

    const findings = assessCloudflareDnsPosture({
      zoneId,
      zoneName,
      observedAt,
      staleRecordAgeDays: 180,
      records,
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.dns.stale-record:stale-1");

    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("Low");
    expect(finding?.status).toBe("open");
    expect(finding?.resourceExternalId).toBe("stale-1");
    expect(finding?.evidence[0]?.resourceExternalId).toBe("stale-1");
  });
});
