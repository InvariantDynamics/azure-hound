import { DefaultAzureCredential } from "@azure/identity";
import { SqlManagementClient } from "@azure/arm-sql";
import { normalizeArmId } from "@azure-inventory/core";
import type { DiscoveredResource } from "../types.js";

export async function collectSqlDatabases(resources: DiscoveredResource[]): Promise<DiscoveredResource[]> {
  const sqlServers = resources.filter((resource) => resource.type === "microsoft.sql/servers");
  if (sqlServers.length === 0) {
    return [];
  }

  const output: DiscoveredResource[] = [];

  for (const server of sqlServers) {
    const resourceGroup = server.resourceGroup;
    if (!resourceGroup) {
      continue;
    }

    try {
      const credential = new DefaultAzureCredential();
      const client = new SqlManagementClient(credential, server.subscriptionId);

      for await (const db of client.databases.listByServer(resourceGroup, server.name)) {
        if (!db.name) {
          continue;
        }

        output.push({
          id: normalizeArmId(`${server.id}/databases/${db.name}`),
          name: db.name,
          type: "microsoft.sql/servers/databases",
          location: (db.location ?? server.location).toLowerCase(),
          subscriptionId: server.subscriptionId,
          resourceGroup,
          tags: db.tags ?? server.tags,
          properties: {
            status: db.status,
            collation: db.collation,
            maxSizeBytes: db.maxSizeBytes,
          },
        });
      }
    } catch (error) {
      console.warn(`unable to list SQL databases for ${server.name}`, error);
    }
  }

  return output;
}
