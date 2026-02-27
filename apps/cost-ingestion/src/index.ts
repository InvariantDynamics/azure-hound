import "dotenv/config";
import { ServiceBusClient, type ServiceBusReceivedMessage } from "@azure/service-bus";
import { BlobServiceClient } from "@azure/storage-blob";
import { DefaultAzureCredential } from "@azure/identity";
import {
  CosmosGremlinStore,
  InMemoryGraphStore,
  parseCostExportCsv,
  type GraphStore,
} from "@azure-inventory/core";
import type { CostImportJob, TopologyEdge } from "@azure-inventory/contracts";
import { CostRepository, JobRepository, getPool } from "@azure-inventory/data";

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

function createBlobClient(): BlobServiceClient {
  const connectionString = process.env.COST_EXPORT_STORAGE_CONNECTION_STRING;
  if (connectionString) {
    return BlobServiceClient.fromConnectionString(connectionString);
  }

  const account = process.env.COST_EXPORT_STORAGE_ACCOUNT;
  if (!account) {
    throw new Error("COST_EXPORT_STORAGE_ACCOUNT or COST_EXPORT_STORAGE_CONNECTION_STRING is required");
  }

  return new BlobServiceClient(`https://${account}.blob.core.windows.net`, new DefaultAzureCredential());
}

function parseMessage(message: ServiceBusReceivedMessage): CostImportJob {
  const body = message.body as Record<string, unknown>;
  if (!body || typeof body !== "object") {
    throw new Error("invalid message body");
  }

  const required = ["jobId", "subscriptionId", "date", "exportPath", "correlationId"] as const;
  for (const key of required) {
    if (typeof body[key] !== "string" || !body[key]) {
      throw new Error(`missing ${key}`);
    }
  }

  return body as CostImportJob;
}

async function readExportFiles(blobClient: BlobServiceClient, containerName: string, prefix: string): Promise<string[]> {
  const containerClient = blobClient.getContainerClient(containerName);
  const files: string[] = [];

  for await (const blob of containerClient.listBlobsFlat({ prefix })) {
    if (!blob.name.endsWith(".csv")) {
      continue;
    }

    const blobClientRef = containerClient.getBlobClient(blob.name);
    const download = await blobClientRef.download();
    const data = await streamToString(download.readableStreamBody);
    files.push(data);
  }

  return files;
}

async function processCostJob(
  graphStore: GraphStore,
  blobClient: BlobServiceClient,
  containerName: string,
  message: ServiceBusReceivedMessage,
): Promise<void> {
  const pool = getPool();
  const payload = parseMessage(message);
  const attempt = Number(message.deliveryCount ?? 1);

  await JobRepository.updateJobStatus(pool, payload.jobId, "running");
  await JobRepository.recordJobAttempt(pool, {
    jobId: payload.jobId,
    attemptNumber: attempt,
    status: "running",
    startedAt: new Date().toISOString(),
    message: "cost ingestion started",
  });

  try {
    const prefix = process.env.COST_EXPORT_PREFIX
      ? `${process.env.COST_EXPORT_PREFIX}/${payload.subscriptionId}/${payload.date}`
      : payload.exportPath;

    const csvFiles = await readExportFiles(blobClient, containerName, prefix);
    if (csvFiles.length === 0) {
      throw new Error(`no cost export files found for prefix ${prefix}`);
    }

    const allFacts = csvFiles.flatMap((content) => parseCostExportCsv(content));

    for (const fact of allFacts) {
      await CostRepository.upsertCostFact(pool, fact);
    }

    const rollupGroups = ["subscription", "resourceGroup", "service", "region"] as const;
    for (const groupBy of rollupGroups) {
      const aggregate = new Map<string, { currency: string; actualCost: number; amortizedCost: number }>();
      for (const fact of allFacts) {
        const groupValue =
          groupBy === "subscription"
            ? fact.subscriptionId
            : groupBy === "resourceGroup"
              ? fact.resourceGroup ?? "unattributed"
              : groupBy === "service"
                ? fact.serviceName
                : fact.location ?? "global";

        const key = `${groupValue}|${fact.currency}`;
        const current = aggregate.get(key) ?? { currency: fact.currency, actualCost: 0, amortizedCost: 0 };
        current.actualCost += fact.actualCost;
        current.amortizedCost += fact.amortizedCost;
        aggregate.set(key, current);
      }

      await CostRepository.replaceDailyRollup(
        pool,
        payload.date,
        groupBy,
        [...aggregate.entries()].map(([key, value]) => ({
          groupValue: key.split("|")[0],
          currency: value.currency,
          actualCost: value.actualCost,
          amortizedCost: value.amortizedCost,
        })),
      );
    }

    await upsertCostGraph(graphStore, payload.date, allFacts);

    await JobRepository.updateJobStatus(pool, payload.jobId, "succeeded");
    await JobRepository.recordJobAttempt(pool, {
      jobId: payload.jobId,
      attemptNumber: attempt,
      status: "succeeded",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      message: `ingested ${allFacts.length} cost rows`,
    });
  } catch (error) {
    const attempts = Number(message.deliveryCount ?? 1);
    const errorMessage = error instanceof Error ? error.message : "unknown error";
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

async function upsertCostGraph(
  graphStore: GraphStore,
  date: string,
  facts: ReturnType<typeof parseCostExportCsv>,
): Promise<void> {
  const nodes = new Map<string, { id: string; label: string; properties: Record<string, unknown> }>();
  const edges = new Map<string, TopologyEdge>();

  for (const fact of facts) {
    const costNodeId = `costday:${date}:${fact.currency.toLowerCase()}`;
    nodes.set(costNodeId, {
      id: costNodeId,
      label: "CostDay",
      properties: {
        date,
        currency: fact.currency,
      },
    });

    const resourceNodeId = fact.resourceId ?? `unattributed:${fact.subscriptionId}:${date}`;
    if (!fact.resourceId) {
      nodes.set(resourceNodeId, {
        id: resourceNodeId,
        label: "Resource",
        properties: {
          name: "Unattributed",
          subscriptionId: fact.subscriptionId,
        },
      });
    }

    const edgeId = `${resourceNodeId}->${costNodeId}:cost_for_day`;
    const existing = edges.get(edgeId);
    if (existing) {
      const currentActual = Number(existing.attributes?.actualCost ?? 0);
      const currentAmortized = Number(existing.attributes?.amortizedCost ?? 0);
      existing.attributes = {
        date,
        currency: fact.currency,
        actualCost: currentActual + fact.actualCost,
        amortizedCost: currentAmortized + fact.amortizedCost,
      };
    } else {
      edges.set(edgeId, {
        id: edgeId,
        from: resourceNodeId,
        to: costNodeId,
        type: "COST_FOR_DAY",
        attributes: {
          date,
          currency: fact.currency,
          actualCost: fact.actualCost,
          amortizedCost: fact.amortizedCost,
        },
      });
    }
  }

  await graphStore.upsertNodes([...nodes.values()]);
  await graphStore.upsertEdges([...edges.values()]);
}

async function streamToString(stream: NodeJS.ReadableStream | undefined): Promise<string> {
  if (!stream) {
    return "";
  }

  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf-8");
}

async function main(): Promise<void> {
  const connectionString = process.env.SERVICE_BUS_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error("SERVICE_BUS_CONNECTION_STRING is required");
  }

  const queueName = process.env.SERVICE_BUS_COST_QUEUE ?? "inventory-cost";
  const containerName = process.env.COST_EXPORT_CONTAINER ?? "cost-exports";

  const graphStore = createGraphStore();
  const blobClient = createBlobClient();
  const client = new ServiceBusClient(connectionString);
  const receiver = client.createReceiver(queueName);

  receiver.subscribe(
    {
      processMessage: async (message) => {
        try {
          await processCostJob(graphStore, blobClient, containerName, message);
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
        console.error("cost worker error", args.error);
      },
    },
    {
      autoCompleteMessages: false,
      maxConcurrentCalls: Number(process.env.COST_WORKER_CONCURRENCY ?? 4),
    },
  );

  console.log("cost ingestion worker is running");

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
