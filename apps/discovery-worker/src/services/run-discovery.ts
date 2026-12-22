import { getPool, JobRepository } from "@threat-hound/data";
import type { DiscoveryJob } from "@threat-hound/contracts";
import { collectFromResourceGraph } from "../collectors/arg.js";
import { collectDiagnosticSettings } from "../collectors/diagnostic-settings.js";
import { collectStorageContainers } from "../collectors/storage.js";
import { collectSqlDatabases } from "../collectors/sql.js";
import { collectKeyVaultObjects } from "../collectors/keyvault.js";
import { persistDiscoveryBatch } from "./processor.js";
import type { DiscoveredResource } from "../types.js";

export type DiscoveryRunResult = {
  observedAt: string;
  argResources: number;
  containers: number;
  databases: number;
  keyVaultObjects: number;
  diagnosticSettings: number;
  totalResources: number;
};

export async function runDiscoveryJob(
  payload: DiscoveryJob,
  attemptNumber = 1,
  maxAttempts = 5,
): Promise<DiscoveryRunResult> {
  const pool = getPool();

  await JobRepository.updateJobStatus(pool, payload.jobId, "running");
  await JobRepository.recordJobAttempt(pool, {
    jobId: payload.jobId,
    attemptNumber,
    status: "running",
    startedAt: new Date().toISOString(),
    message: "discovery started",
  });

  try {
    const argResources = await collectFromResourceGraph(payload.subscriptionId);
    const [containers, databases, keyVaultObjects, diagnosticSettings] = await Promise.all([
      collectStorageContainers(argResources),
      collectSqlDatabases(argResources),
      collectKeyVaultObjects(argResources),
      collectDiagnosticSettings(argResources),
    ]);

    const observedAt = new Date().toISOString();
    const resources = dedupeResourcesById([...argResources, ...containers, ...databases, ...keyVaultObjects, ...diagnosticSettings]);
    const totalResources = resources.length;

    await persistDiscoveryBatch(
      {
        tenantId: payload.tenantId,
        subscriptionId: payload.subscriptionId,
        observedAt,
      },
      resources,
    );

    await JobRepository.updateJobStatus(pool, payload.jobId, "succeeded");
    await JobRepository.recordJobAttempt(pool, {
      jobId: payload.jobId,
      attemptNumber,
      status: "succeeded",
      startedAt: observedAt,
      finishedAt: new Date().toISOString(),
      message: `discovered ${totalResources} resources`,
    });

    return {
      observedAt,
      argResources: argResources.length,
      containers: containers.length,
      databases: databases.length,
      keyVaultObjects: keyVaultObjects.length,
      diagnosticSettings: diagnosticSettings.length,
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
