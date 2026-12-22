import type { ProviderResource } from "@threat-hound/contracts";
import type { CloudflareClient } from "../client.js";

export interface CloudflareApiZone {
  readonly id: string;
  readonly name: string;
  readonly status?: string;
  readonly paused?: boolean;
  readonly type?: string;
  readonly account?: {
    readonly id: string;
    readonly name?: string;
  };
  readonly name_servers?: string[];
  readonly original_name_servers?: string[];
  readonly created_on?: string;
  readonly modified_on?: string;
}

export function normalizeCloudflareZone(zone: CloudflareApiZone): ProviderResource {
  const tags: Record<string, string> = {};
  if (zone.status !== undefined) {
    tags.status = zone.status;
  }
  if (zone.paused !== undefined) {
    tags.paused = String(zone.paused);
  }
  if (zone.type !== undefined) {
    tags.zoneType = zone.type;
  }

  return {
    provider: "cloudflare",
    externalId: zone.id,
    tenantId: null,
    accountId: zone.account?.id ?? null,
    subscriptionId: null,
    zoneId: zone.id,
    resourceGroup: null,
    type: "cloudflare/zone",
    name: zone.name,
    region: null,
    tags,
    raw: zone as unknown as Record<string, unknown>,
  };
}

export async function collectCloudflareZones(client: CloudflareClient): Promise<ProviderResource[]> {
  const zones = await client.listAll<CloudflareApiZone>("/zones");
  return zones.map(normalizeCloudflareZone);
}
