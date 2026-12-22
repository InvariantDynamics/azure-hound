import { ServiceBusClient, type ServiceBusReceivedMessage } from "@azure/service-bus";
import { getPool } from "@threat-hound/data";
import type { DiscoveryJob } from "@threat-hound/contracts";
// @ts-expect-error local runtime helper is plain ESM
import { loadWorkspaceEnv } from "../../../scripts/load-env.mjs";
import { runDiscoveryJob } from "./services/run-discovery.js";
import { runCloudflareDiscoveryJob } from "./services/run-cloudflare-discovery.js";

loadWorkspaceEnv(import.meta.url);

const MAX_DELIVERY_COUNT = 5;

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

async function processDiscoveryMessage(message: ServiceBusReceivedMessage): Promise<void> {
  const payload = asDiscoveryJob(message);
  const deliveryCount = Number(message.deliveryCount ?? 1);

  if (payload.provider === "cloudflare") {
    await runCloudflareDiscoveryJob(payload, deliveryCount, MAX_DELIVERY_COUNT);
  } else {
    await runDiscoveryJob(payload, deliveryCount, MAX_DELIVERY_COUNT);
  }
}

async function main(): Promise<void> {
  const connectionString = process.env.SERVICE_BUS_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error("SERVICE_BUS_CONNECTION_STRING is required");
  }

  const queueName = process.env.SERVICE_BUS_DISCOVERY_QUEUE ?? "inventory-discovery";
  const client = new ServiceBusClient(connectionString);
  const receiver = client.createReceiver(queueName);

  receiver.subscribe(
    {
      processMessage: async (message) => {
        try {
          await processDiscoveryMessage(message);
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
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
