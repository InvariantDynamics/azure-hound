import type { ProviderFinding, ProviderResource, SecurityEvidenceEvent } from "@threat-hound/contracts";

const DEFAULT_STALE_RECORD_AGE_DAYS = 180;

export interface CloudflareDnsPostureInput {
  readonly zoneId: string;
  readonly zoneName: string;
  readonly records: readonly ProviderResource[];
  readonly accountId?: string | null;
  readonly observedAt?: string;
  readonly staleRecordAgeDays?: number;
}

interface DnsRecordView {
  readonly externalId: string;
  readonly name: string;
  readonly type: string;
  readonly content: string;
  readonly createdOn: string | null;
  readonly modifiedOn: string | null;
  readonly raw: Record<string, unknown>;
}

export function assessCloudflareDnsPosture(input: CloudflareDnsPostureInput): ProviderFinding[] {
  const observedAt = input.observedAt ?? new Date().toISOString();
  const staleRecordAgeDays = input.staleRecordAgeDays ?? DEFAULT_STALE_RECORD_AGE_DAYS;
  const zoneName = normalizeHostname(input.zoneName);

  const dnsRecords = input.records
    .filter((record) => record.type === "cloudflare/dns-record")
    .map(normalizeDnsRecordView);

  const findings: ProviderFinding[] = [];

  if (!hasSpfRecord(dnsRecords, zoneName)) {
    findings.push(
      buildZoneFinding({
        findingKey: "cloudflare.dns.missing-spf",
        title: "Missing SPF record",
        severity: "High",
        status: "open",
        description: `No SPF TXT record found for zone ${input.zoneName}`,
        zoneId: input.zoneId,
        zoneName: input.zoneName,
        accountId: input.accountId ?? null,
        observedAt,
        staleRecordAgeDays,
      }),
    );
  }

  if (!hasDmarcRecord(dnsRecords, zoneName)) {
    findings.push(
      buildZoneFinding({
        findingKey: "cloudflare.dns.missing-dmarc",
        title: "Missing DMARC record",
        severity: "High",
        status: "open",
        description: `No DMARC TXT record found at _dmarc.${input.zoneName}`,
        zoneId: input.zoneId,
        zoneName: input.zoneName,
        accountId: input.accountId ?? null,
        observedAt,
        staleRecordAgeDays,
      }),
    );
  }

  if (!hasDkimRecord(dnsRecords, zoneName)) {
    findings.push(
      buildZoneFinding({
        findingKey: "cloudflare.dns.missing-dkim",
        title: "Missing DKIM record",
        severity: "Medium",
        status: "open",
        description: `No DKIM selector record found for zone ${input.zoneName}`,
        zoneId: input.zoneId,
        zoneName: input.zoneName,
        accountId: input.accountId ?? null,
        observedAt,
        staleRecordAgeDays,
      }),
    );
  }

  for (const record of dnsRecords) {
    if (isWildcardRecord(record.name, zoneName)) {
      findings.push(
        buildRecordFinding({
          findingKey: "cloudflare.dns.wildcard-record",
          title: "Wildcard DNS record present",
          severity: "Medium",
          status: "open",
          description: `Wildcard record detected: ${record.name}`,
          zoneId: input.zoneId,
          zoneName: input.zoneName,
          record,
          observedAt,
          accountId: input.accountId ?? null,
          staleRecordAgeDays,
        }),
      );
    }

    if (isStaleRecord(record, observedAt, staleRecordAgeDays)) {
      findings.push(
        buildRecordFinding({
          findingKey: "cloudflare.dns.stale-record",
          title: "Stale DNS record",
          severity: "Low",
          status: "open",
          description: `DNS record has not been updated in ${staleRecordAgeDays}+ days: ${record.name}`,
          zoneId: input.zoneId,
          zoneName: input.zoneName,
          record,
          observedAt,
          accountId: input.accountId ?? null,
          staleRecordAgeDays,
        }),
      );
    }
  }

  return findings;
}

function normalizeDnsRecordView(resource: ProviderResource): DnsRecordView {
  const raw = resource.raw as Record<string, unknown>;
  const type = String(raw.type ?? resource.tags.recordType ?? "");
  const content = String(raw.content ?? resource.tags.content ?? "");
  const createdOn = toOptionalString(raw.created_on);
  const modifiedOn = toOptionalString(raw.modified_on);

  return {
    externalId: resource.externalId,
    name: resource.name,
    type,
    content,
    createdOn,
    modifiedOn,
    raw,
  };
}

function hasSpfRecord(records: readonly DnsRecordView[], zoneName: string): boolean {
  return records.some((record) => {
    if (record.type.toUpperCase() !== "TXT") {
      return false;
    }

    const isZoneApex = normalizeHostname(record.name) === zoneName;
    const hasSpfMarker = record.content.toLowerCase().includes("v=spf1");
    return isZoneApex && hasSpfMarker;
  });
}

function hasDmarcRecord(records: readonly DnsRecordView[], zoneName: string): boolean {
  const dmarcName = `_dmarc.${zoneName}`;

  return records.some((record) => {
    if (record.type.toUpperCase() !== "TXT") {
      return false;
    }

    const isDmarcName = normalizeHostname(record.name) === dmarcName;
    const hasDmarcMarker = record.content.toUpperCase().includes("V=DMARC1");
    return isDmarcName && hasDmarcMarker;
  });
}

function hasDkimRecord(records: readonly DnsRecordView[], zoneName: string): boolean {
  const dkimSuffix = `._domainkey.${zoneName}`;

  return records.some((record) => {
    const normalizedName = normalizeHostname(record.name);

    if (!normalizedName.endsWith(dkimSuffix)) {
      return false;
    }

    const recordType = record.type.toUpperCase();
    const content = record.content.toLowerCase();
    return recordType === "TXT" || recordType === "CNAME" || content.includes("k=rsa") || content.includes("p=");
  });
}

function isWildcardRecord(recordName: string, zoneName: string): boolean {
  const normalizedName = normalizeHostname(recordName);

  if (normalizedName === "*") {
    return true;
  }

  return normalizedName.startsWith("*.") && normalizedName.endsWith(zoneName);
}

function isStaleRecord(record: DnsRecordView, observedAt: string, staleRecordAgeDays: number): boolean {
  const referenceTimestamp = record.modifiedOn ?? record.createdOn;
  if (referenceTimestamp === null) {
    return false;
  }

  const observedAtMs = Date.parse(observedAt);
  const referenceMs = Date.parse(referenceTimestamp);

  if (!Number.isFinite(observedAtMs) || !Number.isFinite(referenceMs)) {
    return false;
  }

  const ageMs = observedAtMs - referenceMs;
  const staleThresholdMs = staleRecordAgeDays * 24 * 60 * 60 * 1000;
  return ageMs >= staleThresholdMs;
}

interface ZoneFindingInput {
  readonly findingKey: string;
  readonly title: string;
  readonly severity: "Critical" | "High" | "Medium" | "Low" | "Informational" | "Unknown";
  readonly status: string;
  readonly description: string;
  readonly zoneId: string;
  readonly zoneName: string;
  readonly accountId: string | null;
  readonly observedAt: string;
  readonly staleRecordAgeDays: number;
}

function buildZoneFinding(input: ZoneFindingInput): ProviderFinding {
  const evidence: SecurityEvidenceEvent = {
    provider: "cloudflare",
    source: "cloudflare-dns-posture",
    eventType: input.findingKey,
    occurredAt: input.observedAt,
    subject: {
      kind: "zone",
      externalId: input.zoneId,
      name: input.zoneName,
      resourceType: "cloudflare/zone",
      metadata: {
        accountId: input.accountId,
        description: input.description,
        staleRecordAgeDays: input.staleRecordAgeDays,
      },
    },
    actor: null,
    target: null,
    ip: null,
    domain: input.zoneName,
    url: null,
    resourceExternalId: input.zoneId,
    correlationIds: [input.findingKey, input.zoneId],
    severity: input.severity,
    raw: {
      checkType: input.findingKey,
      description: input.description,
    },
  };

  return {
    provider: "cloudflare",
    resourceExternalId: input.zoneId,
    findingKey: input.findingKey,
    title: input.title,
    severity: input.severity,
    status: input.status,
    evidence: [evidence],
    remediation: null,
  };
}

interface RecordFindingInput {
  readonly findingKey: string;
  readonly title: string;
  readonly severity: "Critical" | "High" | "Medium" | "Low" | "Informational" | "Unknown";
  readonly status: string;
  readonly description: string;
  readonly zoneId: string;
  readonly zoneName: string;
  readonly record: DnsRecordView;
  readonly observedAt: string;
  readonly accountId: string | null;
  readonly staleRecordAgeDays: number;
}

function buildRecordFinding(input: RecordFindingInput): ProviderFinding {
  const evidence: SecurityEvidenceEvent = {
    provider: "cloudflare",
    source: "cloudflare-dns-posture",
    eventType: input.findingKey,
    occurredAt: input.observedAt,
    subject: {
      kind: "dns-record",
      externalId: input.record.externalId,
      name: input.record.name,
      resourceType: "cloudflare/dns-record",
      metadata: {
        zoneId: input.zoneId,
        zoneName: input.zoneName,
        recordType: input.record.type,
        accountId: input.accountId,
        description: input.description,
        staleRecordAgeDays: input.staleRecordAgeDays,
      },
    },
    actor: null,
    target: null,
    ip: null,
    domain: input.zoneName,
    url: null,
    resourceExternalId: input.record.externalId,
    correlationIds: [input.findingKey, input.zoneId, input.record.externalId],
    severity: input.severity,
    raw: {
      checkType: input.findingKey,
      zoneId: input.zoneId,
      record: input.record.raw,
      description: input.description,
    },
  };

  return {
    provider: "cloudflare",
    resourceExternalId: input.record.externalId,
    findingKey: `${input.findingKey}:${input.record.externalId}`,
    title: input.title,
    severity: input.severity,
    status: input.status,
    evidence: [evidence],
    remediation: null,
  };
}

function toOptionalString(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }

  return null;
}

function normalizeHostname(value: string): string {
  return value.trim().replace(/\.$/, "").toLowerCase();
}
