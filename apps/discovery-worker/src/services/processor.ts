import type { PoolClient } from "pg";
import type { GraphStore, GraphUpsertNode } from "@azure-inventory/core";
import {
  buildHierarchyEdges,
  buildReferenceEdges,
  normalizeTags,
  parseArmId,
  sha256Json,
} from "@azure-inventory/core";
import type { TopologyEdge } from "@azure-inventory/contracts";
import { ResourceRepository, withTransaction } from "@azure-inventory/data";
import type { DiscoveredResource, DiscoveryContext } from "../types.js";

export async function persistDiscoveryBatch(
  graphStore: GraphStore,
  context: DiscoveryContext,
  resources: DiscoveredResource[],
): Promise<void> {
  const nodes: GraphUpsertNode[] = [];
  const edges: TopologyEdge[] = [];

  const tenantNodeId = `tenant:${context.tenantId.toLowerCase()}`;
  const subscriptionNodeId = `subscription:${context.subscriptionId.toLowerCase()}`;

  nodes.push({
    id: tenantNodeId,
    label: "Tenant",
    properties: { id: context.tenantId },
  });

  nodes.push({
    id: subscriptionNodeId,
    label: "Subscription",
    properties: { id: context.subscriptionId },
  });

  for (const resource of resources) {
    const tags = normalizeTags(resource.tags);
    const propertiesHash = sha256Json(resource.properties ?? {});

    await withTransaction(async (tx: PoolClient) => {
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
    });

    nodes.push({
      id: resource.id,
      label: resourceTypeToVertexLabel(resource.type),
      properties: {
        name: resource.name,
        type: resource.type,
        location: resource.location,
        subscriptionId: resource.subscriptionId,
        resourceGroup: resource.resourceGroup ?? "",
      },
    });

    const regionNodeId = `region:${resource.location.toLowerCase()}`;
    nodes.push({
      id: regionNodeId,
      label: "Region",
      properties: {
        name: resource.location.toLowerCase(),
      },
    });

    edges.push({
      id: `${resource.id}->${regionNodeId}:located_in`,
      from: resource.id,
      to: regionNodeId,
      type: "LOCATED_IN",
    });

    edges.push(...buildHierarchyEdges(context.tenantId, context.subscriptionId, resource.resourceGroup ?? null, resource.id));
    edges.push(...buildReferenceEdges(resource.id, resource.properties ?? {}));

    for (const [key, value] of Object.entries(tags)) {
      const tagNodeId = `tag:${key}=${value}`;
      nodes.push({
        id: tagNodeId,
        label: "Tag",
        properties: { key, value },
      });

      edges.push({
        id: `${resource.id}->${tagNodeId}:tagged_with`,
        from: resource.id,
        to: tagNodeId,
        type: "TAGGED_WITH",
      });
    }

    const dataPlaneParent = deriveDataPlaneParent(resource.id, resource.type);
    if (dataPlaneParent) {
      edges.push({
        id: `${dataPlaneParent}->${resource.id}:child_of`,
        from: dataPlaneParent,
        to: resource.id,
        type: "CHILD_OF",
      });
    }
  }

  await graphStore.upsertNodes(dedupeNodes(nodes));
  await graphStore.upsertEdges(dedupeEdges(edges));
}

function dedupeNodes(nodes: GraphUpsertNode[]): GraphUpsertNode[] {
  const map = new Map<string, GraphUpsertNode>();
  for (const node of nodes) {
    map.set(node.id, node);
  }
  return [...map.values()];
}

function dedupeEdges(edges: TopologyEdge[]): TopologyEdge[] {
  const map = new Map<string, TopologyEdge>();
  for (const edge of edges) {
    map.set(edge.id, edge);
  }
  return [...map.values()];
}

function resourceTypeToVertexLabel(type: string): string {
  if (type === "microsoft.storage/storageaccounts/blobservices/containers") {
    return "StorageContainer";
  }

  if (type === "microsoft.sql/servers/databases") {
    return "SqlDatabase";
  }

  if (type.startsWith("microsoft.keyvault/vaults/")) {
    return "KeyVaultObject";
  }

  if (type === "microsoft.resources/subscriptions/resourcegroups") {
    return "ResourceGroup";
  }

  return "Resource";
}

function deriveDataPlaneParent(resourceId: string, type: string): string | null {
  const normalizedType = type.toLowerCase();

  if (normalizedType === "microsoft.storage/storageaccounts/blobservices/containers") {
    return resourceId.replace(/\/blobservices\/default\/containers\/[^/]+$/i, "");
  }

  if (normalizedType === "microsoft.sql/servers/databases") {
    return resourceId.replace(/\/databases\/[^/]+$/i, "");
  }

  if (normalizedType.startsWith("microsoft.keyvault/vaults/")) {
    return resourceId.replace(/\/(secrets|keys|certificates)\/[^/]+$/i, "");
  }

  const parsed = parseArmId(resourceId);
  if (parsed?.resourceType?.includes("/")) {
    return resourceId.split("/").slice(0, -2).join("/");
  }

  return null;
}
