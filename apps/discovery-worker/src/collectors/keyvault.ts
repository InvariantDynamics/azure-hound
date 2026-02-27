import { DefaultAzureCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";
import { normalizeArmId } from "@azure-inventory/core";
import type { DiscoveredResource } from "../types.js";

export async function collectKeyVaultObjects(resources: DiscoveredResource[]): Promise<DiscoveredResource[]> {
  const vaults = resources.filter((resource) => resource.type === "microsoft.keyvault/vaults");
  if (vaults.length === 0) {
    return [];
  }

  const credential = new DefaultAzureCredential();
  const output: DiscoveredResource[] = [];

  for (const vault of vaults) {
    try {
      const url = `https://${vault.name}.vault.azure.net`;
      const client = new SecretClient(url, credential);

      for await (const secret of client.listPropertiesOfSecrets()) {
        if (!secret.name) {
          continue;
        }

        output.push({
          id: normalizeArmId(`${vault.id}/secrets/${secret.name}`),
          name: secret.name,
          type: "microsoft.keyvault/vaults/secrets",
          location: vault.location,
          subscriptionId: vault.subscriptionId,
          resourceGroup: vault.resourceGroup,
          tags: vault.tags,
          properties: {
            enabled: secret.enabled,
            createdOn: secret.createdOn?.toISOString(),
            updatedOn: secret.updatedOn?.toISOString(),
            expiresOn: secret.expiresOn?.toISOString(),
            recoveryLevel: secret.recoveryLevel,
          },
        });
      }
    } catch (error) {
      console.warn(`unable to list key vault objects for ${vault.name}`, error);
    }
  }

  return output;
}
