import type { ProviderResource } from "@threat-hound/contracts";
import type { CloudflareClient } from "../client.js";

export interface CloudflareApiDnsRecord {
  readonly id: string;
  readonly zone_id: string;
  readonly zone_name: string;
  readonly name: string;
  readonly type: string;
  readonly content: string;
  readonly ttl: number;
  readonly proxied: boolean;
  readonly priority?: number;
  readonly created_on?: string;
  readonly modified_on?: string;
}

export function normalizeCloudflareDnsRecord(record: CloudflareApiDnsRecord): ProviderResource {
  const tags: Record<string, string> = {
    recordType: record.type,
    content: record.content,
    ttl: String(record.ttl),
    proxied: String(record.proxied),
  };

  if (record.priority !== undefined) {
    tags.priority = String(record.priority);
  }

  return {
    provider: "cloudflare",
    externalId: record.id,
    tenantId: null,
    accountId: null,
    subscriptionId: null,
    zoneId: record.zone_id,
    resourceGroup: null,
    type: "cloudflare/dns-record",
    name: record.name,
    region: null,
    tags,
    raw: record as unknown as Record<string, unknown>,
  };
}

export async function collectCloudflareDnsRecords(
  client: CloudflareClient,
  zoneId: string,
): Promise<ProviderResource[]> {
  const records = await client.listAll<CloudflareApiDnsRecord>(`/zones/${zoneId}/dns_records`);
  return records.map(normalizeCloudflareDnsRecord);
}
