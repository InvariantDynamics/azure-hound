import type { ProviderResource } from "@threat-hound/contracts";
import type { CloudflareClient } from "../client.js";

export interface CloudflareApiAccount {
  readonly id: string;
  readonly name: string;
  readonly status?: string;
  readonly type?: string;
  readonly created_on?: string;
  readonly settings?: Record<string, unknown>;
}

export function normalizeCloudflareAccount(account: CloudflareApiAccount): ProviderResource {
  return {
    provider: "cloudflare",
    externalId: account.id,
    tenantId: null,
    accountId: account.id,
    subscriptionId: null,
    zoneId: null,
    resourceGroup: null,
    type: "cloudflare/account",
    name: account.name,
    region: null,
    tags: {},
    raw: account as unknown as Record<string, unknown>,
  };
}

export async function collectCloudflareAccounts(client: CloudflareClient): Promise<ProviderResource[]> {
  const accounts = await client.listAll<CloudflareApiAccount>("/accounts");
  return accounts.map(normalizeCloudflareAccount);
}
