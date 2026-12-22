import type { PoolClient } from "pg";
import { normalizeTags, sha256Json } from "@threat-hound/core";
import { ResourceRepository, withTransaction } from "@threat-hound/data";
import type { DiscoveredResource, DiscoveryContext } from "../types.js";

export async function persistDiscoveryBatch(
  context: DiscoveryContext,
  resources: DiscoveredResource[],
): Promise<void> {
  await withTransaction(async (tx: PoolClient) => {
    const resourceGroups = new Map<string, { id: string; subscriptionId: string; name: string; location: string | null }>();

    for (const resource of resources) {
      if (!resource.resourceGroup) {
        continue;
      }

      const resourceGroupId = `rg:${resource.subscriptionId}/${resource.resourceGroup}`;
      if (!resourceGroups.has(resourceGroupId)) {
        resourceGroups.set(resourceGroupId, {
          id: resourceGroupId,
          subscriptionId: resource.subscriptionId,
          name: resource.resourceGroup,
          location: resource.location ?? null,
        });
      }
    }

    for (const resourceGroup of resourceGroups.values()) {
      await ResourceRepository.upsertResourceGroup(tx, resourceGroup);
    }

    for (const resource of resources) {
      const tags = normalizeTags(resource.tags);
      const propertiesHash = sha256Json(resource.properties ?? {});

      await ResourceRepository.upsertResource(tx, {
        id: resource.id,
        tenantId: context.tenantId,
        subscriptionId: resource.subscriptionId,
        resourceGroup: resource.resourceGroup,
        type: resource.type,
        name: resource.name,
        location: resource.location,
        tags,
        propertiesHash,
        properties: resource.properties,
        firstSeenAt: context.observedAt,
        lastSeenAt: context.observedAt,
        isDeleted: false,
      });

      await ResourceRepository.insertResourceSnapshot(
        tx,
        resource.id,
        {
          id: resource.id,
          type: resource.type,
          name: resource.name,
          location: resource.location,
          tags,
          properties: resource.properties ?? {},
        },
        context.observedAt,
      );

      await ResourceRepository.upsertResourceTags(tx, resource.id, tags, context.observedAt);
    }
  });
}
