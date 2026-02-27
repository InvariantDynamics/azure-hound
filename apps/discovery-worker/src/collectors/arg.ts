import { ResourceGraphClient } from "@azure/arm-resourcegraph";
import { DefaultAzureCredential } from "@azure/identity";
import { normalizeArmId } from "@azure-inventory/core";
import type { DiscoveredResource } from "../types.js";

const ARG_QUERY = `
Resources
| project id, name, type, location, resourceGroup, subscriptionId, tags, properties
`;

export async function collectFromResourceGraph(subscriptionId: string): Promise<DiscoveredResource[]> {
  const credential = new DefaultAzureCredential();
  const client = new ResourceGraphClient(credential);

  const collected: DiscoveredResource[] = [];
  let skipToken: string | undefined;

  do {
    const response = (await client.resources({
      subscriptions: [subscriptionId],
      query: ARG_QUERY,
      options: {
        top: 1000,
        skipToken,
      },
    })) as {
      data?: unknown[];
      skipToken?: string;
    };

    const rows = response.data ?? [];
    for (const row of rows as Array<Record<string, unknown>>) {
      const id = typeof row.id === "string" ? normalizeArmId(row.id) : undefined;
      if (!id) {
        continue;
      }

      collected.push({
        id,
        name: String(row.name ?? id.split("/").at(-1) ?? "unknown"),
        type: String(row.type ?? "unknown").toLowerCase(),
        location: String(row.location ?? "global").toLowerCase(),
        subscriptionId: String(row.subscriptionId ?? subscriptionId).toLowerCase(),
        resourceGroup: typeof row.resourceGroup === "string" ? row.resourceGroup.toLowerCase() : undefined,
        tags: (row.tags as Record<string, unknown>) ?? {},
        properties: (row.properties as Record<string, unknown>) ?? {},
      });
    }

    skipToken = response.skipToken;
  } while (skipToken);

  return collected;
}
