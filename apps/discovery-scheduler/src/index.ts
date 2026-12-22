import { ServiceBusClient } from "@azure/service-bus";
import { SubscriptionClient } from "@azure/arm-subscriptions";
import { v4 as uuidv4 } from "uuid";
import { createAzureCredential } from "@threat-hound/core";
import { getPool, JobRepository } from "@threat-hound/data";
// @ts-expect-error local runtime helper is plain ESM
import { loadWorkspaceEnv } from "../../../scripts/load-env.mjs";

loadWorkspaceEnv(import.meta.url);

async function listSubscriptions(): Promise<string[]> {
  if (process.env.THREAT_HOUND_AZURE_SUBSCRIPTIONS) {
    return process.env.THREAT_HOUND_AZURE_SUBSCRIPTIONS.split(",").map((value) => value.trim().toLowerCase());
  }

  try {
    const credential = createAzureCredential();
    const client = new SubscriptionClient(credential);
    const subscriptions: string[] = [];
    const subscriptionIterator = (client as any).subscriptions?.list?.() ?? (client as any).subscription?.list?.();
    if (!subscriptionIterator) {
      throw new Error("Subscription client does not expose list iterator");
    }
    for await (const subscription of subscriptionIterator) {
      if (subscription.subscriptionId) {
        subscriptions.push(subscription.subscriptionId.toLowerCase());
      }
    }
    return subscriptions;
  } catch (error) {
    console.warn("Falling back to DB subscriptions due to Azure API error", error);
  }

  const pool = getPool();
  const rows = await pool.query("SELECT id FROM subscriptions ORDER BY id ASC");
  return rows.rows.map((row: any) => row.id as string);
}

async function listCloudflareAccounts(): Promise<string[]> {
  if (process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS) {
    return process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS.split(",").map((value) => value.trim().toLowerCase());
  }

  const pool = getPool();
  const rows = await pool.query(
    "SELECT account_id FROM provider_accounts WHERE provider = 'cloudflare' ORDER BY account_id ASC"
  );
  return rows.rows.map((row: any) => row.account_id as string);
}

async function main(): Promise<void> {
  const connectionString = process.env.SERVICE_BUS_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error("SERVICE_BUS_CONNECTION_STRING is required");
  }

  const queueName = process.env.SERVICE_BUS_DISCOVERY_QUEUE ?? "inventory-discovery";
  const tenantId = (process.env.AZURE_TENANT_ID ?? "unknown-tenant").toLowerCase();

  const serviceBusClient = new ServiceBusClient(connectionString);
  const sender = serviceBusClient.createSender(queueName);
  const pool = getPool();

  try {
    const subscriptions = await listSubscriptions();
    const cloudflareAccounts = await listCloudflareAccounts();
    const now = new Date().toISOString();

    for (const subscriptionId of subscriptions) {
      const jobId = uuidv4();
      const correlationId = uuidv4();

      await JobRepository.createJob(pool, {
        id: jobId,
        type: "discovery",
        status: "queued",
        tenantId,
        subscriptionId,
        correlationId,
        scheduledAt: now,
      });

      await sender.sendMessages({
        body: {
          jobId,
          tenantId,
          subscriptionId,
          correlationId,
          scheduledAt: now,
        },
      });

      console.log(`queued discovery job ${jobId} for ${subscriptionId}`);
    }

    for (const accountId of cloudflareAccounts) {
      const jobId = uuidv4();
      const correlationId = uuidv4();

      await JobRepository.createJob(pool, {
        id: jobId,
        type: "discovery",
        status: "queued",
        tenantId,
        subscriptionId: accountId,
        correlationId,
        scheduledAt: now,
      });

      await sender.sendMessages({
        body: {
          jobId,
          tenantId,
          subscriptionId: accountId,
          correlationId,
          scheduledAt: now,
          provider: "cloudflare",
          accountId,
        },
      });

      console.log(`queued cloudflare discovery job ${jobId} for ${accountId}`);
    }
  } finally {
    await sender.close();
    await serviceBusClient.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
