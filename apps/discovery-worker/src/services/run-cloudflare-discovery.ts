import { getPool, JobRepository } from "@threat-hound/data";
import type { DiscoveryJob } from "@threat-hound/contracts";
import {
  createCloudflareClient,
  collectCloudflareAccounts,
  collectCloudflareZones,
  collectCloudflareDnsRecords,
} from "@threat-hound/core";
import { persistDiscoveryBatch } from "./processor.js";
import type { DiscoveredResource } from "../types.js";

export type CloudflareDiscoveryRunResult = {
  observedAt: string;
  accounts: number;
  zones: number;
  dnsRecords: number;
  totalResources: number;
};

export async function runCloudflareDiscoveryJob(
  payload: DiscoveryJob,
  attemptNumber = 1,
  maxAttempts = 5,
): Promise<CloudflareDiscoveryRunResult> {
  const pool = getPool();

  await JobRepository.updateJobStatus(pool, payload.jobId, "running");
  await JobRepository.recordJobAttempt(pool, {
    jobId: payload.jobId,
    attemptNumber,
    status: "running",
    startedAt: new Date().toISOString(),
    message: "cloudflare discovery started",
  });

  try {
    const apiToken = process.env.CLOUDFLARE_API_TOKEN ?? "";
    if (!apiToken) {
      throw new Error("CLOUDFLARE_API_TOKEN is not configured");
    }

    const client = createCloudflareClient({ auth: { apiToken } });

    const accountId = payload.accountId ?? payload.subscriptionId;
    const accounts = await collectCloudflareAccounts(client);
    const zones = await collectCloudflareZones(client);

    const dnsRecordPromises = zones.map((zone) =>
      collectCloudflareDnsRecords(client, zone.externalId).catch((error) => {
        console.warn(`Failed to collect DNS records for zone ${zone.externalId}:`, error);
        return [];
      }),
    );
    const dnsRecords = (await Promise.all(dnsRecordPromises)).flat();

    const observedAt = new Date().toISOString();
    const allProviderResources = [...accounts, ...zones, ...dnsRecords];
    const resources = allProviderResources.map((pr) => ({
      id: pr.externalId,
      name: pr.name,
      type: pr.type,
      location: pr.region ?? "global",
      subscriptionId: pr.accountId ?? accountId,
      resourceGroup: pr.resourceGroup ?? undefined,
      tags: pr.tags as Record<string, unknown>,
      properties: pr.raw,
    }));
    const deduped = dedupeResourcesById(resources);
    const totalResources = deduped.length;

    await persistDiscoveryBatch(
      {
        tenantId: payload.tenantId,
        subscriptionId: accountId,
        observedAt,
      },
      deduped,
    );

    await JobRepository.updateJobStatus(pool, payload.jobId, "succeeded");
    await JobRepository.recordJobAttempt(pool, {
      jobId: payload.jobId,
      attemptNumber,
      status: "succeeded",
      startedAt: observedAt,
      finishedAt: new Date().toISOString(),
      message: `discovered ${totalResources} cloudflare resources`,
    });

    return {
      observedAt,
      accounts: accounts.length,
      zones: zones.length,
      dnsRecords: dnsRecords.length,
      totalResources,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "unknown error";
    const status = attemptNumber >= maxAttempts ? "dead-lettered" : "failed";

    await JobRepository.updateJobStatus(pool, payload.jobId, status, errorMessage);
    await JobRepository.recordJobAttempt(pool, {
      jobId: payload.jobId,
      attemptNumber,
      status,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      message: errorMessage,
    });

    throw error;
  }
}

function dedupeResourcesById(resources: DiscoveredResource[]): DiscoveredResource[] {
  const resourceMap = new Map<string, DiscoveredResource>();
  for (const resource of resources) {
    resourceMap.set(resource.id, resource);
  }

  return [...resourceMap.values()];
}
