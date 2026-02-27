import "dotenv/config";
import { ServiceBusClient, type ServiceBusReceivedMessage } from "@azure/service-bus";
import { getPool, JobRepository } from "@azure-inventory/data";
import { CosmosGremlinStore, InMemoryGraphStore, type GraphStore } from "@azure-inventory/core";
import type { DiscoveryJob } from "@azure-inventory/contracts";
import { collectFromResourceGraph } from "./collectors/arg.js";
import { collectStorageContainers } from "./collectors/storage.js";
import { collectSqlDatabases } from "./collectors/sql.js";
import { collectKeyVaultObjects } from "./collectors/keyvault.js";
import { persistDiscoveryBatch } from "./services/processor.js";

const MAX_DELIVERY_COUNT = 5;

function createGraphStore(): GraphStore {
  const endpoint = process.env.COSMOS_GREMLIN_ENDPOINT;
  const database = process.env.COSMOS_GREMLIN_DATABASE;
  const graph = process.env.COSMOS_GREMLIN_GRAPH;
  const key = process.env.COSMOS_GREMLIN_KEY;

  if (endpoint && database && graph && key) {
    return new CosmosGremlinStore({ endpoint, database, graph, key });
  }

  return new InMemoryGraphStore();
}

function asDiscoveryJob(message: ServiceBusReceivedMessage): DiscoveryJob {
  const body = message.body as Record<string, unknown>;
  if (!body || typeof body !== "object") {
    throw new Error("message body is invalid");
  }

  const required = ["jobId", "tenantId", "subscriptionId", "correlationId", "scheduledAt"] as const;
  for (const key of required) {
    if (typeof body[key] !== "string" || !body[key]) {
      throw new Error(`message body missing ${key}`);
    }
  }

  return body as DiscoveryJob;
}

async function processDiscoveryMessage(
  graphStore: GraphStore,
  message: ServiceBusReceivedMessage,
): Promise<void> {
  const pool = getPool();
  const payload = asDiscoveryJob(message);

  await JobRepository.updateJobStatus(pool, payload.jobId, "running");
  await JobRepository.recordJobAttempt(pool, {
    jobId: payload.jobId,
    attemptNumber: Number(message.deliveryCount ?? 1),
    status: "running",
    startedAt: new Date().toISOString(),
    message: "discovery started",
  });

  try {
    const argResources = await collectFromResourceGraph(payload.subscriptionId);
    const [containers, databases, keyVaultObjects] = await Promise.all([
      collectStorageContainers(argResources),
      collectSqlDatabases(argResources),
      collectKeyVaultObjects(argResources),
    ]);

    const observedAt = new Date().toISOString();
    await persistDiscoveryBatch(graphStore, {
      tenantId: payload.tenantId,
      subscriptionId: payload.subscriptionId,
      observedAt,
    }, [...argResources, ...containers, ...databases, ...keyVaultObjects]);

    await JobRepository.updateJobStatus(pool, payload.jobId, "succeeded");
    await JobRepository.recordJobAttempt(pool, {
      jobId: payload.jobId,
      attemptNumber: Number(message.deliveryCount ?? 1),
      status: "succeeded",
      startedAt: observedAt,
      finishedAt: new Date().toISOString(),
      message: `discovered ${argResources.length + containers.length + databases.length + keyVaultObjects.length} resources`,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "unknown error";
    const attempts = Number(message.deliveryCount ?? 1);
    const status = attempts >= MAX_DELIVERY_COUNT ? "dead-lettered" : "failed";

    await JobRepository.updateJobStatus(pool, payload.jobId, status, errorMessage);
    await JobRepository.recordJobAttempt(pool, {
      jobId: payload.jobId,
      attemptNumber: attempts,
      status,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      message: errorMessage,
    });

    throw error;
  }
}

async function main(): Promise<void> {
  const connectionString = process.env.SERVICE_BUS_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error("SERVICE_BUS_CONNECTION_STRING is required");
  }

  const queueName = process.env.SERVICE_BUS_DISCOVERY_QUEUE ?? "inventory-discovery";
  const graphStore = createGraphStore();
  const client = new ServiceBusClient(connectionString);
  const receiver = client.createReceiver(queueName);

  receiver.subscribe(
    {
      processMessage: async (message) => {
        try {
          await processDiscoveryMessage(graphStore, message);
          await receiver.completeMessage(message);
        } catch (error) {
          const deliveryCount = Number(message.deliveryCount ?? 1);
          if (deliveryCount >= MAX_DELIVERY_COUNT) {
            await receiver.deadLetterMessage(message, {
              deadLetterReason: "max-delivery-exceeded",
              deadLetterErrorDescription:
                error instanceof Error ? error.message : "unknown error",
            });
          } else {
            await receiver.abandonMessage(message);
          }
        }
      },
      processError: async (args) => {
        console.error("discovery worker error", args.error);
      },
    },
    {
      autoCompleteMessages: false,
      maxConcurrentCalls: Number(process.env.DISCOVERY_WORKER_CONCURRENCY ?? 4),
    },
  );

  console.log("discovery worker is running");

  const shutdown = async () => {
    await receiver.close();
    await client.close();
    await getPool().end();
    const maybeClose = graphStore as { close?: () => Promise<void> };
    await maybeClose.close?.();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
