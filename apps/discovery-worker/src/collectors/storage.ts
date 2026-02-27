import { DefaultAzureCredential } from "@azure/identity";
import { BlobServiceClient } from "@azure/storage-blob";
import { normalizeArmId } from "@azure-inventory/core";
import type { DiscoveredResource } from "../types.js";

export async function collectStorageContainers(
  resources: DiscoveredResource[],
): Promise<DiscoveredResource[]> {
  const storageAccounts = resources.filter((resource) => resource.type === "microsoft.storage/storageaccounts");
  if (storageAccounts.length === 0) {
    return [];
  }

  const credential = new DefaultAzureCredential();
  const output: DiscoveredResource[] = [];

  for (const account of storageAccounts) {
    try {
      const endpoint = `https://${account.name}.blob.core.windows.net`;
      const client = new BlobServiceClient(endpoint, credential);
      for await (const container of client.listContainers()) {
        output.push({
          id: normalizeArmId(`${account.id}/blobServices/default/containers/${container.name}`),
          name: container.name,
          type: "microsoft.storage/storageaccounts/blobservices/containers",
          location: account.location,
          subscriptionId: account.subscriptionId,
          resourceGroup: account.resourceGroup,
          tags: account.tags,
          properties: {
            lastModified: container.properties.lastModified?.toISOString(),
            etag: container.properties.etag,
            leaseStatus: container.properties.leaseStatus,
          },
        });
      }
    } catch (error) {
      console.warn(`unable to list containers for ${account.name}`, error);
    }
  }

  return output;
}
